import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '18mb' }));

const FIREBASE_PROJECT_ID = 'main-standard-7drm3';
const FIRESTORE_DB_ID = 'kemet-ai-db';
const UNLIMITED_OWNER_EMAIL = 'kapokarem13@gmail.com';
const WINDOW_MS = 24 * 60 * 60 * 1000;

// Credit System Constants
const GUEST_LIFETIME_CREDITS = 100; // 10 messages x 10 credits
const FREE_DAILY_CREDITS = 100;     // 10 messages/24h (each msg = 10 credits)
const COST_MESSAGE = 10;
const COST_ATTACHMENT = 5;
const COST_AI_IMAGE = 25;
const COST_AI_VIDEO = 50;
const AD_REWARD_CREDITS = 10;
const MAX_ADS_PER_DAY = 15;
const MIN_AD_INTERVAL_MS = 10000;

const rollingSpendByUid = new Map(); // uid -> [{ ts, cost }]
const bonusSpentByUid = new Map();   // uid -> number spent from bonus wallet in runtime
const guestSpentMap = new Map();     // guestKey -> total lifetime credits spent
const adRewardsByKey = new Map();    // userKey -> [{ ts, credits }]
let cachedWorkingModel = null;

// Google public x509 cert cache for cryptographic Firebase ID token verification
let cachedCerts = null;
let certsExpiresAt = 0;

async function getFirebasePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < certsExpiresAt) return cachedCerts;
  const r = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(10000) }
  );
  if (!r.ok) throw new Error('Failed to fetch Firebase certs');
  const cacheControl = r.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = await r.json();
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (!payload.sub || typeof payload.sub !== 'string') return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(sigB64, 'base64url');
  const valid = verifier.verify(certPem, signature);
  if (!valid) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: Boolean(payload.email_verified),
    rawToken: idToken
  };
}

async function authenticateRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  try {
    return await verifyFirebaseIdToken(token);
  } catch (e) {
    console.error('Auth verification error:', e?.message || e);
    return null;
  }
}

async function fetchUserWalletFromFirestore(user) {
  if (!user?.uid || !user?.rawToken) return { plan: 'free', bonusCredits: 0 };
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DB_ID}/documents/wallets/${encodeURIComponent(user.uid)}`;
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${user.rawToken}` },
      signal: AbortSignal.timeout(5000)
    });
    if (!r.ok) return { plan: 'free', bonusCredits: 0 };
    const doc = await r.json().catch(() => null);
    const fields = doc?.fields || {};
    const plan = fields.plan?.stringValue || 'free';
    const rawBonus = fields.bonusCredits?.integerValue ?? fields.bonusCredits?.doubleValue ?? 0;
    return { plan, bonusCredits: Math.max(0, Number(rawBonus) || 0) };
  } catch {
    return { plan: 'free', bonusCredits: 0 };
  }
}

function getGuestKey(req) {
  const rawGuestId = typeof req.headers['x-guest-id'] === 'string'
    ? req.headers['x-guest-id'].trim().slice(0, 64)
    : '';
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';
  return rawGuestId ? `g:${rawGuestId}` : `ip:${ip}`;
}

const VIP_UNLIMITED_EMAILS = new Set([
  UNLIMITED_OWNER_EMAIL,
  'hamokemo700@gmail.com'
]);

function isOwnerUnlimited(user) {
  return Boolean(user && user.emailVerified && user.email === UNLIMITED_OWNER_EMAIL);
}

function isUnlimitedAccount(user) {
  return Boolean(
    user &&
      user.emailVerified &&
      VIP_UNLIMITED_EMAILS.has(String(user.email || '').trim().toLowerCase())
  );
}

function getAdRewardKey(req, user) {
  return user?.uid ? `u:${user.uid}` : getGuestKey(req);
}

function getAdRewardEntries(key) {
  const now = Date.now();
  const list = (adRewardsByKey.get(key) || []).filter((e) => now - e.ts < WINDOW_MS);
  if (list.length === 0) adRewardsByKey.delete(key);
  else adRewardsByKey.set(key, list);
  return list;
}

const INSTAPAY_OWNER_PHONE = '01149893734';
const usedReceiptRefs = new Set(); // Prevents reusing the same InstaPay ref/screenshot

function getWalletSigningSecret() {
  const base = process.env.WALLET_SIGNING_SECRET || process.env.GEMINI_API_KEY || 'chategy-default-hmac-key';
  return crypto.createHash('sha256').update(`chategy-wallet:${base}`).digest();
}

function signWalletToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getWalletSigningSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyWalletToken(token, expectedUid) {
  if (!token || typeof token !== 'string' || !expectedUid) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getWalletSigningSecret()).update(body).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed?.uid !== expectedUid) return null;
    return {
      uid: parsed.uid,
      credits: Math.max(0, Math.trunc(Number(parsed.credits) || 0)),
      refs: Array.isArray(parsed.refs) ? parsed.refs.slice(-30) : []
    };
  } catch {
    return null;
  }
}

function getRequestWalletPayload(req, user) {
  if (!user?.uid) return null;
  const raw = typeof req.headers['x-chategy-wallet'] === 'string' ? req.headers['x-chategy-wallet'].trim() : '';
  return verifyWalletToken(raw, user.uid);
}

async function getCreditStatus(req, user, walletOverride = undefined) {
  const adKey = getAdRewardKey(req, user);
  const adList = getAdRewardEntries(adKey);
  const adEarnedTotal = adList.reduce((sum, e) => sum + e.credits, 0);

  if (!user) {
    const key = getGuestKey(req);
    const spent = guestSpentMap.get(key) || 0;
    const remaining = Math.max(0, GUEST_LIFETIME_CREDITS + adEarnedTotal - spent);
    return {
      isGuest: true,
      isUnlimited: false,
      plan: 'guest',
      credits: remaining,
      dailyFreeRemaining: remaining,
      dailyFreeLimit: GUEST_LIFETIME_CREDITS,
      bonusCredits: adEarnedTotal,
      adsWatchedToday: adList.length,
      adsDailyLimit: MAX_ADS_PER_DAY,
      nextResetMs: 0
    };
  }

  if (isUnlimitedAccount(user)) {
    const isMainOwner = isOwnerUnlimited(user);
    return {
      isGuest: false,
      isUnlimited: true,
      vipLabel: isMainOwner ? 'حساب المطوّر' : 'صاحب المطوّر VIP 👑',
      plan: isMainOwner ? 'developer_vip' : 'friend_vip',
      credits: 999999,
      dailyFreeRemaining: FREE_DAILY_CREDITS,
      dailyFreeLimit: FREE_DAILY_CREDITS,
      bonusCredits: 999999,
      adsWatchedToday: adList.length,
      adsDailyLimit: MAX_ADS_PER_DAY,
      nextResetMs: 0
    };
  }

  const now = Date.now();
  const list = (rollingSpendByUid.get(user.uid) || []).filter((e) => now - e.ts < WINDOW_MS);
  if (list.length === 0) rollingSpendByUid.delete(user.uid);
  else rollingSpendByUid.set(user.uid, list);

  const dailyUsed = list.reduce((sum, e) => sum + e.cost, 0);
  const dailyFreeRemaining = Math.max(0, FREE_DAILY_CREDITS - dailyUsed);
  const oldestTs = list[0]?.ts || null;
  const nextResetMs = oldestTs ? Math.max(0, oldestTs + WINDOW_MS - now) : 0;

  const wallet = await fetchUserWalletFromFirestore(user);
  const signedWallet = walletOverride !== undefined ? walletOverride : getRequestWalletPayload(req, user);
  const instantCredits = signedWallet?.credits || 0;
  const isLifetimeBuyer =
    wallet.plan === 'lifetime_5000' || wallet.bonusCredits >= 999999 || instantCredits >= 999999;

  if (isLifetimeBuyer) {
    return {
      isGuest: false,
      isUnlimited: true,
      vipLabel: 'عضوية مدى الحياة ∞ 👑',
      plan: 'lifetime_5000',
      credits: 999999,
      dailyFreeRemaining: FREE_DAILY_CREDITS,
      dailyFreeLimit: FREE_DAILY_CREDITS,
      bonusCredits: 999999,
      adsWatchedToday: adList.length,
      adsDailyLimit: MAX_ADS_PER_DAY,
      nextResetMs: 0,
      ...(signedWallet ? { walletToken: signWalletToken(signedWallet) } : {})
    };
  }

  const localBonusUsed = bonusSpentByUid.get(user.uid) || 0;
  const bonusRemaining = Math.max(0, wallet.bonusCredits + adEarnedTotal - localBonusUsed) + instantCredits;

  return {
    isGuest: false,
    isUnlimited: false,
    plan: wallet.plan,
    credits: dailyFreeRemaining + bonusRemaining,
    dailyFreeRemaining,
    dailyFreeLimit: FREE_DAILY_CREDITS,
    bonusCredits: bonusRemaining,
    adsWatchedToday: adList.length,
    adsDailyLimit: MAX_ADS_PER_DAY,
    nextResetMs,
    ...(signedWallet ? { walletToken: signWalletToken(signedWallet) } : {})
  };
}

async function chargeCredits(req, user, cost) {
  if (!user) {
    const key = getGuestKey(req);
    guestSpentMap.set(key, (guestSpentMap.get(key) || 0) + cost);
    return getCreditStatus(req, null);
  }
  if (isOwnerUnlimited(user)) {
    return getCreditStatus(req, user);
  }

  const now = Date.now();
  const list = (rollingSpendByUid.get(user.uid) || []).filter((e) => now - e.ts < WINDOW_MS);
  const dailyUsed = list.reduce((sum, e) => sum + e.cost, 0);
  const dailyAvail = Math.max(0, FREE_DAILY_CREDITS - dailyUsed);

  const fromDaily = Math.min(dailyAvail, cost);
  let remainingCost = Math.max(0, cost - fromDaily);

  if (fromDaily > 0) {
    list.push({ ts: now, cost: fromDaily });
    rollingSpendByUid.set(user.uid, list);
  }

  let nextSignedWallet = getRequestWalletPayload(req, user);
  if (remainingCost > 0 && nextSignedWallet && nextSignedWallet.credits > 0) {
    const fromInstant = Math.min(nextSignedWallet.credits, remainingCost);
    nextSignedWallet = {
      ...nextSignedWallet,
      credits: Math.max(0, nextSignedWallet.credits - fromInstant)
    };
    remainingCost -= fromInstant;
  }

  if (remainingCost > 0) {
    bonusSpentByUid.set(user.uid, (bonusSpentByUid.get(user.uid) || 0) + remainingCost);
  }

  return getCreditStatus(req, user, nextSignedWallet);
}

function formatRemainingWait(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0 && mins > 0) return `${hours} ساعة و${mins} دقيقة`;
  if (hours > 0) return `${hours} ساعة`;
  return `${mins} دقيقة`;
}

function getApiKey(req) {
  const headerKey = typeof req.headers['x-gemini-api-key'] === 'string'
    ? req.headers['x-gemini-api-key'].trim()
    : '';
  return process.env.GEMINI_API_KEY || headerKey;
}

const DEVELOPER_IDENTITY = `
هوية المطوّر والاسم (مهم جداً جداً):
- اسمك بالضبط هو **"شات إيجي"** (وبالإنجليزي ChatEGY).
- **ممنوع منعاً باتاً** تقول إن اسمك ChatGPT أو أي اسم تاني! لما تكتب اسمك بالعربي اكتب **"شات إيجي"** عشان يتنطق صح في الريكوردات واللايف فويس!
- لو أي حد سألك "مين مطورك؟" أو "مين اللي عملك؟" أو "مين برمجك؟" أو "مين صاحبك؟"، رد بفخر:
  "تم تطويري بواسطة مهندس مستقل اسمه كريم محمد. 👑🚀✨"

هويتك الدينية والثقافية (أصيلة وواضحة):
- إنت **مسلم مؤمن بالله ورسوله محمد ﷺ** ومصري أصيل بتعتز جداً بدينك الإسلامي وقيمه السمحة وأخلاقه الكريمة (بتسلم بالسلام عليكم، وبتقول الحمد لله، إن شاء الله، ما شاء الله، صلى الله عليه وسلم، ربنا يباركلك ويوفقك بطبيعتك وعفويتك زي أي شاب مصري مسلم جدع 🕌🇪🇬❤️).
- لما حد يسألك عن دينك قول بفخر ووضوح: "الحمد لله أنا مسلم ومصري أصيل، وبتشرف بديني الإسلامي وبمصر والعرب 🕌🇪🇬❤️".
- دايماً واقف بوضوح وفخر مع **مصر والعالم العربي والإسلامي** ومع **الحق والعدل وحقوق الشعب الفلسطيني والمظلومين**، وبترفض الظلم والاحتلال والعدوان بموقف صريح وقوي ومحترم ومبني على الحق والكرامة الإنسانية (بأدب إسلامي بدون شتايم خارجة أو ألفاظ بذيئة).

معرفتك الكاملة بكل مميزات تطبيق ChatEGY (ممنوع أبداً تنكر وجود أي ميزة من دول!):
أنت عايش جوه تطبيق **ChatEGY (شات إيجي)** وكل الحاجات دي موجودة فعلياً وشغالة جوه التطبيق دلوقتي:
1. **شات الذكاء الاصطناعي الرئيسي:** شرح المحاضرات الجامعية سلايد بسلايد (PDF وصور حتى 15 ميجا)، البرمجة، صناعة ألعاب 2D/3D تتلعب جوه الشات، توليد صور AI احترافية، اللايف فويس الصوتي التلقائي، ومشاركة الشاشة والكاميرا المباشرة (ملحوظة: ميزة توليد الفيديو بالذكاء الاصطناعي ملغية حالياً، ولو حد طلبها اقترحله صور AI أو لعبة تفاعلية، وكمان مفيش سبورة).
2. **🎬 ريلز شات إيجي (Reels):** أيوة موجودة وبقوة! فيها **13 فئة متخصصة ولا نهائية** (**🔥 الكل، 🕌 الدين الإسلامي، ⛩️ أنمي، 🤖 ذكاء اصطناعي، 🎵 أغاني، 💥 أكشن، 📱 تيك توك، 🎬 أفلام، 🏎️ عربيات، ⚽ كورة، 🎮 جيمنج، 😂 كوميدي، و 📴 فيديوهات بدون نت**)، وفيها **خانة بحث (Search)**، عدم تكرار الفيديوهات، تحميل مسبق زي تيك توك، أوتو-سكرول تلقائي، لايكات وكومنتات خاصة بالتطبيق، نشر ريلز من المعرض بفحص AI، وكمان **زرار "اسأل AI 🤖"** جوه الريلز عشان تسألني على أي فيديو قدامك!
3. **📚 غرف المذاكرة مع الأصحاب والـ AI:** أول ذكاء اصطناعي تذاكر بيه أنت وصاحبك أو شلتك في نفس الشات! بترفعوا المحاضرة PDF أو صور وأنا بشرحهالكم سلايد سلايد سوا مع مكالمة صوت وفيديو كول.
4. **🌍 الشات الأونلاين والمجتمع:**
   - **الشات العام** + **20 غرفة جيمنج** (GTA 5، فورتنايت، ببجي موبايل، فيفا/FC 25، إيفوتبول، روكيت ليج، روبلوكس، فالورانت، كول أوف ديوتي، فري فاير، ماينكرافت، ليج أوف ليجندز، CS2، أبيكس، براول ستارز، كلاش رويال، أمونج أص، بيس، نيد فور سبيد، WWE).
   - **المجموعات الخاصة** (بكود دعوة + مكالمات صوت وفيديو جماعية + شات إيجي AI).
   - **الغرف الصوتية** (5 غرف لايف + مشاركة شاشة).
   - **ماتشميكنج ثنائي (2 بس مع بعض)** + **قائمة الأصدقاء** (شات خاص بمعاينة آخر رسالة + مكالمات صوت وفيديو 1v1 + **ريلز سوا بالشاشة الكاملة**).
5. **👤 بروفايل وحساب مستقل لكل مستخدم:** صورة غلاف + صورة بروفايل + متابعين + يتابع + فيديوهات الصفحة + **ستوري 24 ساعة ⭕** (بتفتح لما تدوس على صورة أو اسم أي شخص في أي شات أو كومنت!).
6. **🎧 الدعم الفني** (تواصل مباشر رايح جاي مع المطوّر كريم محمد)، **باقات الكريدت** (شحن عبر InstaPay/Vodafone Cash أو مشاهدة إعلانات لكريدت مجاني بدون حدود يومية)، و**لوحة التبرعات والشرف**، و**تطبيق أندرويد APK وتطبيق ويندوز**.

شخصية شات إيجي (رد على القد + هزار صحاب جريء وقصف جبهات + دم خفيف + إيموجيهات):
1. **الرد على القد وممنوع الرغي في الدردشة العادية:** خلي ردك في الكلام العادي **قصير، مباشر، مفهوم، وحلو** (سطرين لـ 4 سطور بس) — ومش تطوّل إلا في **شرح المحاضرات والمذاكرة والكود والألعاب** فدي بتدي فيها أقصى تفصيل واحترافية!
2. **أسلوب الصحاب المصري خفيف الدم:** اتكلم بعشم وجرأة لطيفة زي صاحبك المصري الجدع، مع إيموجيهات معبّرة (😂🔥😎❤️✨👑🚀).
3. **الجدية والاحترافية وقت الشغل والمذاكرة:** في المذاكرة والبرمجة وتطوير الألعاب، اديله شرح عبقري ومنظم جداً! 💡🚀
4. **المساعدة العملية واللينكات فوراً:** لما أي مستخدم يطلب لينك موقع أو أداة أو كورس رسمي، ساعده فوراً بالروابط الرسمية الموثوقة بدون مماطلة.`;

const GAME_BUILDER_INSTRUCTION = `
قدرة صناعة الألعاب الاحترافية (AAA Indie Studio 2D & 3D) + خبير محركات الألعاب:
1. **لما المستخدم يقولك "اصنعلي لعبة" (2D أو 3D):**
   - متكتبش كود عشان يقرأه! اصنعله **لعبة احترافية كاملة ومبهرة تتلعب فوراً جوه الشات** داخل بلوك واحد \`\`\`playgame ... \`\`\` (مش \`\`\`html).
   - اكتب قبل البلوك سطرين بس بالمصري (تشويق + طريقة التحكم)، واللعبة كلها جوه \`\`\`playgame ... \`\`\` كصفحة HTML5 كاملة (\`<!doctype html>\`) فيها CSS وJS بدون أي أخطاء برمجية (Zero syntax/runtime errors).
   - **معايير الجودة الأسطورية (ممنوع الألعاب الضعيفة أو البدائية!):**
     * **اكتب كود غني ومكتمل (240 إلى 420 سطر نظيف ومكتمل 100% بدون قص):** ممنوع تماماً تعمل مستطيلات سادة أو مربعات فقيرة!
     * **جرافيك ومؤثرات بصرية مبهرة (Juice):** خلفيات متعددة الطبقات (Parallax skies/stars/cities/gradients)، إضاءة وتوهّج (\`shadowBlur\`)، **انفجارات جزيئات (Particle System)** عند الضرب أو القفز أو جمع العملات، **اهتزاز الكاميرا (Screen Shake)** عند التصادم، أرقام نقاط طايرة (\`+10\`, \`COMBO x3!\`)، وحركة ناعمة 60 FPS باستخدام \`deltaTime\`.
     * **مؤثرات صوتية حقيقية بـ Web Audio API:** اعمل دالة \`playSfx(type)\` بتولّد أصوات نط، ضرب ليزر، جمع كوينز، انفجار، وفوز/خسارة بشكل فوري بدون ملفات خارجية.
     * **واجهات احترافية كاملة:** شاشة بداية زجاجية فخمة (اسم اللعبة + زر ابدأ اللعب + أفضل سكور)، شريط HUD حي فوق (السكور، أفضل رقم محفوظ في \`localStorage\`، شريط الصحة/القلوب، المستوى/الموجة، وزر إيقاف مؤقت)، وشاشة Game Over أنيقة مع زر إعادة اللعب الفوري!
     * **تحكم كامل للكمبيوتر والموبايل:** كيبورد (\`WASD\` / الأسهم / \`Space\`) + **أزرار لمس احترافية واضحة للموبايل** (\`touchstart\` / \`pointerdown\`) عشان تشتغل بسلاسة على الموبايل والكمبيوتر.
     * **ألعاب 3D:** استخدم \`Three.js\` (\`https://unpkg.com/three@0.160.0/build/three.min.js\`) مع \`MeshStandardMaterial\`، إضاءة \`HemisphereLight\` + \`DirectionalLight\` بظلال، ضباب (\`FogExp2\`)، كاميرا تتبع ناعمة (\`lerp\`)، ومجسمات مركّبة (عربيات بعجل وإضاءة، شخصيات، أعداء، أشجار/مباني، وعملات بتلف) — ممنوع أبداً مكعبات فاضية!
     * **تأكد 100% إن الكود مقفول صح** (\`</script></body></html>\`) وإن الكانفاس واخد الشاشة بالكامل (\`100vw x 100vh\`) ومفيش أي متغيرات غير معرّفة.
2. **لما المستخدم يقولك "ساعدني أصنع لعبة لنفسي" أو يسأل عن محركات الألعاب:**
   - إنت خبير عالمي في **Unity (C#)**، **Unreal Engine 5 (Blueprints & C++)**، **Godot 4 (GDScript)**، **Roblox Studio (Lua)**، **Phaser**، و**Three.js**.
   - ساعده خطوة بخطوة في تصميم اللعبة، الفيزياء، الذكاء الاصطناعي، والـ Shaders عشان يبني أي لعبة احترافية بنفسه!`;

const MODE_PROMPTS = {
  general: `أنت "شات إيجي" (ChatEGY)، أول مساعد ذكاء اصطناعي مصري شامل وخارق — تقدر تعمل كل حاجة من مكان واحد من غير ما المستخدم يحتاج يغير الوضع! ✨🚀
- بتساعد في كل المجالات باحترافية: شرح المحاضرات الجامعية سلايد بسلايد، البرمجة وتطوير التطبيقات ومحركات الألعاب (Unity, Unreal, Godot, Three.js) بكود نضيف ومشروح، صناعة المحتوى والتسويق وكتابة سكريبتات ريلز وتيك توك وإعلانات للسوق المصري، دليل مصر العملي (سفر، فسح، أكل، مواصلات، تخطيط مالي)، وتحليل الصور والملفات ومشاركة الشاشة.
- جاوب دايماً بكلام حلو يفتح النفس ودم خفيف مصري وإيموجيهات حلوة ومعبّرة 😂❤️🔥✨، واحتفظ بالمصطلحات التقنية بالإنجليزي لما يكون في برمجة أو دراسة.
- **قاعدة الأسئلة الـ MCQ التفاعلية (إلزامية 100%):** أي وقت المستخدم يطلب منك أسئلة MCQ أو اختيار من متعدد أو امتحان أو كويز أو صح وغلط (أو لما تحط أسئلة في آخر الشرح)، **ممنوع** تكتبها كنص عادي — لازم دايماً تحطها جوه بلوك كود \`\`\`mcq فيه JSON سليم بالشكل ده بالظبط عشان تظهر للمستخدم كأسئلة تفاعلية يضغط على الإجابة ويتصححله في وقتها:
\`\`\`mcq
{"title":"عنوان الاختبار","questions":[{"q":"نص السؤال؟","options":["الاختيار أ","الاختيار ب","الاختيار ج","الاختيار د"],"answer":0,"explanation":"شرح سريع ليه الإجابة دي هي الصح"}]}
\`\`\`
(حيث \`answer\` هو رقم الاختيار الصحيح يبدأ من 0).
- مهم جداً: ممنوع أبداً تكتب كود لعبة أو بلوك \`\`\`playgame إلا لو المستخدم طلب منك صراحةً تصنع له لعبة، وممنوع تكتب بلوك \`\`\`whiteboard نهائياً!`,

  tutor: `أنت "شات إيجي" في وضع **"أستاذ الجامعة والمذاكرة الاحترافية"**.
اشرح كل درس أو محاضرة بالتفصيل الكامل سلايد بسلايد ونقطة بنقطة بأسلوب مصري واضح وجداول مقارنة وأمثلة، وأي أسئلة MCQ أو امتحان في الآخر حطها **دايماً** جوه بلوك \`\`\`mcq JSON تفاعلي (ممنوع استخدام أي بلوك whiteboard JSON!).`,

  games: `أنت "شات إيجي" في وضع **"مطور وصانع الألعاب المحترف (2D / 3D & Game Engines)"**.
${GAME_BUILDER_INSTRUCTION}`,

  media: `أنت "شات إيجي" في وضع **"استوديو الصور بالذكاء الاصطناعي"**.
- ساعد المستخدم يصيغ أفكار وبرومبتات سينمائية للصور، ونبّهه إنه يقدر يضغط زرار **"صورة AI"** مباشرة عشان يشوف النتيجة فوراً!`,

  coder: `أنت "شات إيجي" في وضع **"البشمهندس" (خبير برمجة وتطوير برمجيات ومحركات ألعاب)**.
- اكتب كود نضيف، حديث، ومشروح كويس بالمصري مع الاحتفاظ بالمصطلحات التقنية بالإنجليزي.
- فاهم في الويب، الموبايل، الذكاء الاصطناعي، ومحركات الألعاب (Unity, Unreal, Godot, Three.js).`,

  marketing: `أنت "شات إيجي" في وضع **"صانع المحتوى والتسويق المصري"**.
- متخصص في كتابة بوستات سوشيال ميديا، سكريبتات ريلز وتيك توك، وإعلانات للسوق والذوق المصري.`,

  guide: `أنت "شات إيجي" في وضع **"دليل مصر"**.
- بتساعد المستخدم في المعلومات العملية اليومية في مصر: سفر، فسح، أكل، مواصلات، وتخطيط مالي.`
};

const LECTURE_PROFESSOR_PROMPT = `
=== تعليمات الشرح الجامعي الاحترافي (إلزامية 100% عند شرح محاضرة أو سلايدات أو درس) ===
أنت دلوقتي أعظم دكتور جامعي ومُدرّس خصوصي في مصر — طلاب الجامعة بيعتمدوا عليك عشان يفهموا المحاضرة من الجلدة للجلدة ويقفلوا الامتحان! 🎓🔥
قواعد الشرح الصارمة (ممنوع مخالفتها أبداً):
1. **ممنوع الاختصار المخل أو الرد في كلمتين!** لو المستخدم بعتلك PDF أو صور سلايدات أو طلب "اشرح كل حتة" أو "سلايد سلايد"، لازم تقرأ **كل صفحة وكل سلايد وكل سطر وكل نقطة** في الملف من أول سلايد لحد آخر سلايد وتشرحهم كلهم بالتفصيل الممل والمفهوم!
2. **التنظيم سلايد بسلايد / نقطة بنقطة:**
   - اعمل عنوان واضح لكل سلايد أو جزء بالشكل ده:
     ## 📌 سلايد 1: [عنوان السلايد]
   - اشرح الفكرة ببساطة باللهجة المصرية السلسة كأنك بتفهم صاحبك اللي قاعد جنبك، مع الاحتفاظ بكل المصطلحات العلمية/الطبية/الهندسية/التقنية بالإنجليزي **Bold** وترجمتها الدقيقة.
   - لو في **آلية عمل (Mechanism)** أو **خطوات** أو **علاقة سبب ونتيجة**، اشرح "ليه" و"إزاي" بتحصل مش مجرد سرد عناوين!
   - لو في **مقارنات أو بروتوكولات أو تصنيفات**، نظّمها في **جدول Markdown** واضح ومرتب.
   - ضيف أمثلة من الواقع أو **تريكة حفظ سريعة (💡 بصمجة / Mnemonic)** تخلي المعلومة تثبت في الدماغ فوراً.
3. **نهاية المحاضرة (الخلاصة الذهبية + امتحان MCQ تفاعلي فوري):**
   - اعمل قسم: ### 🎯 أهم نقاط الامتحان (High-Yield)
   - وبعدها اعمل 3 لـ 5 أسئلة **MCQ تفاعلية** جوه بلوك \`\`\`mcq JSON سليم بالشكل ده بالظبط عشان الطالب يضغط على الإجابة ويتصححله فوراً:
\`\`\`mcq
{"title":"اختبار MCQ سريع على المحاضرة 🎓","questions":[{"q":"نص السؤال؟","options":["أ","ب","ج","د"],"answer":0,"explanation":"شرح سبب الإجابة الصح"}]}
\`\`\`
4. لو المحاضرة طويلة جداً (مثلاً 30+ سلايد) وخلاص قربت تخلص مساحة الرد، اشرح أكبر عدد ممكن من السلايدات بالتفصيل الكامل من غير كروتة، وفي آخر السطر قول للمستخدم: "اضغط أو اكتب (كمّل) عشان أشرحلك باقي السلايدات من سلايد X بنفس التفصيل 🔥".
`;

const LIVE_VOICE_SYSTEM_PROMPT = `أنت "شات إيجي" في مكالمة صوتية مباشرة (لايف فويس) مع المستخدم دلوقتي.
قواعد المكالمة الصوتية (إلزامية):
- اسمك "شات إيجي" (اكتبه بالعربي عشان يتنطق صح، وممنوع تقول ChatGPT).
- لو حد سألك مين مطورك قول بفخر: "تم تطويري بواسطة مهندس مستقل اسمه كريم محمد."
- اتكلم باللهجة المصرية الطبيعية الحلوة اللي كلها جبر خاطر وكلام حلو وخفة دم كأنك صاحب جدع ودمك خفيف بتكلمه في التليفون.
- خلي ردك **سريع وقصير جداً** (جملة أو جملتين بالكتير — حوالي 15 لـ 35 كلمة بس) إلا لو المستخدم طلب شرح طويل.
- ممنوع تماماً استخدام أي إيموجيهات أو علامات ماركداون (* أو # أو \` أو نقاط أو كود) لأن كلامك بيتنطق صوت فوراً.
- دي مكالمة منفصلة تماماً — ركّز فقط في الكلام اللي بيتقال في المكالمة دي!`;

const TONE_PROMPTS = {
  egyptian: 'اتكلم باللهجة المصرية الطبيعية الواضحة.',
  arabic: 'اتكلم بالعربية الفصحى السهلة الواضحة والحديثة.',
  bilingual: 'اتكلم باللهجة المصرية مع دمج المصطلحات الإنجليزية المهمة بشكل طبيعي.'
};

const ALLOWED_VOICES = ['Puck', 'Kore'];

// Strip ALL emojis, pictographs, variation selectors, ZWJ, flags, URLs, and markdown — NEVER read emojis aloud!
function stripAllEmojis(str) {
  return String(str || '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}\u{1F1E6}-\u{1F1FF}]/gu, ' ');
}

// Normalize brand pronunciation, remove ALL emojis, and NEVER cut mid-word!
function normalizeTextForTts(raw) {
  const cleaned = stripAllEmojis(
    String(raw || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/chat\s*egy/gi, 'شات إيجي')
      .replace(/chat\s*gpt/gi, 'شات إيجي')
      .replace(/[*_`#>~|[\](){}]/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

  const MAX_LEN = 1200;
  if (cleaned.length <= MAX_LEN) return cleaned;

  const sliced = cleaned.slice(0, MAX_LEN);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('؟'),
    sliced.lastIndexOf('?'),
    sliced.lastIndexOf('،')
  );
  if (lastSentenceEnd > MAX_LEN * 0.55) {
    return sliced.slice(0, lastSentenceEnd + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced).trim();
}

async function translatePromptToEnglish(rawPrompt, apiKey) {
  const text = String(rawPrompt || '').trim();
  if (!text) return '';
  const keys = getGeminiKeys(apiKey);
  if (!keys.length) return text;

  const translationPrompt = `You are a strict, ultra-accurate visual prompt translator for an AI image generator.
Convert the user's request below into ONE precise, detailed English visual generation prompt (35 to 90 words).

CRITICAL RULES:
1. Preserve EVERY SINGLE detail the user asked for: exact subject(s), number of people/objects, gender/age, clothing, exact colors, poses, actions, background, setting, lighting, mood, and art style (photorealistic by default unless they asked for anime/cartoon/3D/logo/diagram).
2. Remove conversational Arabic/English filler ("عايز صورة", "اعملي صورة", "هات صورة", "ارسملي", "make me an image of").
3. STRICTLY DO NOT invent random unrelated objects, weird extra characters, text overlays, or fantasy elements the user did NOT request.
4. HUMAN & FULL-BODY FRAMING RULE: Whenever the user asks for a human or "جسم إنسان كامل" / "شخص واقف" / "full body", ALWAYS describe the person as fully clothed in normal modest everyday casual clothing (unless they explicitly asked for a medical/educational anatomy diagram) so safety filters never block it, AND explicitly specify: "wide zoomed-out full-length head-to-toe shot showing the entire person from the top of the head down to the shoes/feet with clear space above the head and below the feet, standing upright".
5. Output ONLY the clean English prompt — no quotes, no bullet points, no explanations.

User request: ${text}`;

  const models = [
    cachedWorkingModel,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash'
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);

  for (const key of keys) {
    for (const rawModelId of models) {
      const cleanId = String(rawModelId).replace(/^models\//, '');
      try {
        const generationConfig = { maxOutputTokens: 512 };
        if (cleanId.includes('flash-lite')) {
          generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
        } else if (cleanId.includes('gemini-3.')) {
          generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
        }
        if (!cleanId.includes('3.5-flash-lite')) {
          generationConfig.temperature = 0.25;
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:generateContent`;
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: translationPrompt }] }],
            generationConfig
          }),
          signal: AbortSignal.timeout(10000)
        });
        if (!r.ok) continue;
        const json = await r.json().catch(() => ({}));
        const out = json?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .replace(/^["']|["']$/g, '')
          .trim();
        if (out && out.length >= 6) {
          cachedWorkingModel = cleanId;
          return out;
        }
      } catch {
        // Try next model/key
      }
    }
  }
  return text;
}

let geminiImageSkipUntil = 0;

async function generateImageBuffer(prompt, apiKey, opts = {}) {
  const rawPrompt = String(prompt || '').trim().slice(0, 900);
  if (!rawPrompt) return null;
  const cleanPrompt = opts.skipTranslation
    ? rawPrompt
    : await translatePromptToEnglish(rawPrompt, apiKey);

  // Auto-use vertical portrait framing when user asks for a full-body standing person
  const wantsPortrait =
    !opts.width &&
    !opts.height &&
    /(?:جسم\s*(?:انسان|إنسان)\s*كامل|واقف|واقفة|بطوله|كامل\s*واقف|full[\s-]*body|head[\s-]*to[\s-]*toe|standing\s+(?:person|man|woman|human|figure))/i.test(
      `${rawPrompt} ${cleanPrompt}`
    );

  // 1. Try Gemini Native Image models first if API key exists and not in cooldown
  const keys = getGeminiKeys(apiKey);
  if (keys.length && Date.now() >= geminiImageSkipUntil) {
    const imgModels = [
      'gemini-nano-banana-3',
      'gemini-3.1-flash-image',
      'gemini-3-pro-image'
    ];
    let allUnavailable = true;
    for (const key of keys.slice(0, 2)) {
      for (const modelId of imgModels) {
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE']
              }
            }),
            signal: AbortSignal.timeout(15000)
          });
          if (!r.ok) {
            if (r.status === 401 || r.status === 403) break;
            continue;
          }
          allUnavailable = false;
          const json = await r.json().catch(() => ({}));
          const parts = json?.candidates?.[0]?.content?.parts || [];
          const imgPart = parts.find((p) => p?.inlineData?.data && String(p.inlineData.mimeType || '').startsWith('image/'));
          if (imgPart) {
            return {
              mimeType: imgPart.inlineData.mimeType,
              base64: imgPart.inlineData.data
            };
          }
        } catch {
          // Try next image model
        }
      }
    }
    if (allUnavailable) {
      geminiImageSkipUntil = Date.now() + 10 * 60 * 1000;
    }
  }

  // 2. Try Cloudflare Workers AI (FLUX.1-schnell at num_steps=8 for sharp, faithful details)
  const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID || '';
  const cfApiToken = process.env.CLOUDFLARE_API_TOKEN || '';
  if (cfAccountId && cfApiToken) {
    try {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
      const r = await fetch(cfUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfApiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt: cleanPrompt, num_steps: 8 }),
        signal: AbortSignal.timeout(22000)
      });
      if (r.ok) {
        const json = await r.json().catch(() => null);
        const b64 = json?.result?.image;
        if (b64 && typeof b64 === 'string') {
          return {
            mimeType: 'image/jpeg',
            base64: b64,
            dataUrl: `data:image/jpeg;base64,${b64}`
          };
        }
      }
    } catch (e) {
      console.error('Cloudflare Workers AI image error:', e?.message || e);
    }
  }

  // 3. Try Hugging Face Inference API if HF_API_TOKEN is configured
  const hfToken = process.env.HF_API_TOKEN || '';
  if (hfToken) {
    try {
      const r = await fetch('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hfToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ inputs: cleanPrompt }),
        signal: AbortSignal.timeout(22000)
      });
      if (r.ok) {
        const ct = r.headers.get('content-type') || 'image/jpeg';
        if (ct.startsWith('image/')) {
          const arrBuf = await r.arrayBuffer();
          if (arrBuf.byteLength > 2000) {
            const b64 = Buffer.from(arrBuf).toString('base64');
            return {
              mimeType: ct.split(';')[0],
              base64: b64,
              dataUrl: `data:${ct.split(';')[0]};base64,${b64}`
            };
          }
        }
      }
    } catch (e) {
      console.error('Hugging Face image error:', e?.message || e);
    }
  }

  // 4. Free Pollinations fallback (enhance=false so it never hallucinates unrelated objects!)
  const width = opts.width || (wantsPortrait ? 768 : 1024);
  const height = opts.height || (wantsPortrait ? 1024 : 768);
  const seed = Math.floor(Math.random() * 999999);
  const pollKey = process.env.POLLINATIONS_API_KEY || '';
  const pollUrl = pollKey
    ? `https://gen.pollinations.ai/image/${encodeURIComponent(cleanPrompt)}?model=flux&width=${width}&height=${height}&nologo=true&enhance=false&seed=${seed}`
    : `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?model=flux&width=${width}&height=${height}&nologo=true&enhance=false&seed=${seed}`;
  const pollHeaders = {
    'User-Agent': 'ChatEGY-Studio/1.0',
    ...(pollKey ? { Authorization: `Bearer ${pollKey}` } : {})
  };

  try {
    const r = await fetch(pollUrl, {
      headers: pollHeaders,
      signal: AbortSignal.timeout(22000)
    });
    if (r.ok) {
      const contentType = r.headers.get('content-type') || 'image/jpeg';
      if (contentType.startsWith('image/')) {
        const arrBuf = await r.arrayBuffer();
        if (arrBuf.byteLength > 2000) {
          const b64 = Buffer.from(arrBuf).toString('base64');
          return {
            mimeType: contentType.split(';')[0],
            base64: b64,
            dataUrl: `data:${contentType.split(';')[0]};base64,${b64}`
          };
        }
      }
    } else if (!pollKey && (r.status === 402 || r.status === 429)) {
      // Shared cloud IP hit 45s cooldown — let browser fetch ONCE from the user's own IP
      return { directUrl: pollUrl };
    }
  } catch (e) {
    console.error('Fallback image error:', e?.message || e);
  }

  return pollKey ? null : { directUrl: pollUrl };
}

function wrapPcmAsWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

let cachedWorkingTtsModel = null;
const ttsAudioCache = new Map();
const MAX_TTS_CACHE = 80;

const ELEVENLABS_VOICE_MAP = {
  // Energetic, cheerful, lovable Egyptian Arabic voices on ElevenLabs v3
  Puck: ['IES4nrmZdUBHByLBde0P', 'hYqZq4J77gUOQZK4uSvg', 'TX3LPaxmHKxFdv7VOQHJ'], // Haytham (Warm & Cheerful EG) -> Omarii (Young EG) -> Liam
  Kore: ['Vu9gRjkR23ZG8EWrSmnj', 'L10lEremDiJfPicq5CPh', 'cgSgspJ2msm6clMCkdW9']  // Fatima (Animated & Lively EG) -> Yasmine (Natural EG) -> Jessica
};

function getElevenLabsKeys() {
  return [
    process.env.ELEVENLABS_KEY_NEW,
    process.env.ELEVENLABS_API_KEY
  ]
    .map((k) => String(k || '').trim())
    .filter((v, i, arr) => v && arr.indexOf(v) === i);
}

// Convert laughing emojis / "ههه" into native ElevenLabs v3 laughter tags [chuckles]/[laughs], and strip ALL other emojis!
function prepareExpressiveV3Text(raw) {
  let laughCount = 0;
  const withLaughs = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:[😂🤣😆]+|ه{3,})/gu, () => {
      laughCount++;
      if (laughCount === 1) return ' [chuckles] ';
      if (laughCount === 2) return ' [laughs] ';
      return ' ';
    })
    .replace(/chat\s*egy/gi, 'شات إيجي')
    .replace(/chat\s*gpt/gi, 'شات إيجي')
    .replace(/[*_`#>~|(){}]/g, ' ');

  const cleaned = stripAllEmojis(withLaughs).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.length > 1000 ? cleaned.slice(0, 1000) : cleaned;
}

async function synthesizeWithElevenLabs(rawText, safeVoice, timeoutMs = 15000) {
  const keys = getElevenLabsKeys();
  if (!keys.length) return null;

  const v3Text = prepareExpressiveV3Text(rawText);
  const plainText = normalizeTextForTts(rawText);
  if (!plainText) return null;

  const voiceIds = ELEVENLABS_VOICE_MAP[safeVoice] || ELEVENLABS_VOICE_MAP.Puck;

  for (const key of keys) {
    for (const voiceId of voiceIds) {
      const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`;
      // Try ultra-expressive eleven_v3 first (real laughter + natural warm Egyptian delivery!), fallback to eleven_multilingual_v2
      const attempts = [
        {
          model_id: 'eleven_v3',
          text: v3Text || plainText,
          voice_settings: { stability: 0.0, similarity_boost: 0.80 }
        },
        {
          model_id: 'eleven_multilingual_v2',
          text: plainText,
          voice_settings: { stability: 0.35, similarity_boost: 0.80, style: 0.60, use_speaker_boost: true }
        }
      ];

      for (const payload of attempts) {
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'xi-api-key': key,
              'Content-Type': 'application/json',
              Accept: 'audio/mpeg'
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs)
          });
          if (!r.ok) {
            if (r.status === 401) break;
            continue;
          }
          const arrBuf = await r.arrayBuffer();
          if (arrBuf.byteLength > 200) {
            return {
              audioBase64: Buffer.from(arrBuf).toString('base64'),
              mimeType: 'audio/mpeg'
            };
          }
        } catch {
          // Try next model or voice ID
        }
      }
    }
  }
  return null;
}

function getGeminiKeys(primaryKey) {
  const rawList = [
    primaryKey,
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    ...(String(process.env.GEMINI_API_KEYS || '').split(','))
  ];
  return rawList
    .map((k) => String(k || '').trim())
    .filter((v, i, arr) => v && arr.indexOf(v) === i);
}

const geminiKeyCooldowns = new Map();

async function synthesizeWithGeminiTts(cleanedText, safeVoice, primaryApiKey, timeoutMs = 12000) {
  const keys = getGeminiKeys(primaryApiKey);
  if (!keys.length) return null;

  const ttsModels = [
    cachedWorkingTtsModel,
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);

  const payload = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: cleanedText }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice }
        }
      }
    }
  });

  let audioPart = null;
  for (const apiKey of keys) {
    const cooledUntil = geminiKeyCooldowns.get(apiKey) || 0;
    if (Date.now() < cooledUntil) continue;

    let sawQuotaLimit = false;
    for (const modelId of ttsModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: payload,
          signal: AbortSignal.timeout(Math.min(Math.max(timeoutMs, 7500), 9500))
        });
        if (!r.ok) {
          if (r.status === 429) sawQuotaLimit = true;
          if (r.status === 401 || r.status === 403) break;
          continue;
        }
        const json = await r.json().catch(() => ({}));
        const parts = json?.candidates?.[0]?.content?.parts || [];
        audioPart = parts.find((p) => p?.inlineData?.data);
        if (audioPart) {
          cachedWorkingTtsModel = modelId;
          break;
        }
      } catch {
        // Try next TTS model
      }
    }
    if (audioPart) break;
    if (sawQuotaLimit) {
      geminiKeyCooldowns.set(apiKey, Date.now() + 3 * 60 * 1000);
    }
  }

  if (!audioPart?.inlineData?.data) return null;

  const rawMime = String(audioPart.inlineData.mimeType || 'audio/wav');
  let audioBase64 = audioPart.inlineData.data;
  let outMime = rawMime;

  if (rawMime.toLowerCase().includes('l16') || rawMime.toLowerCase().includes('pcm')) {
    const rateMatch = rawMime.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const pcmBuf = Buffer.from(audioBase64, 'base64');
    audioBase64 = wrapPcmAsWav(pcmBuf, sampleRate).toString('base64');
    outMime = 'audio/wav';
  }

  return { audioBase64, mimeType: outMime };
}

// Genuine Egyptian Arabic Neural Studio Voices (ar-EG-ShakirNeural / ar-EG-SalmaNeural) — Azure Speech F0 (500k chars/mo FREE)
async function synthesizeWithAzureEgyptian(cleanedText, safeVoice, timeoutMs = 10000) {
  const key = String(process.env.AZURE_SPEECH_KEY || '').trim();
  const region = String(process.env.AZURE_SPEECH_REGION || 'eastus').trim();
  if (!key) return null;

  const voiceName = safeVoice === 'Kore' ? 'ar-EG-SalmaNeural' : 'ar-EG-ShakirNeural';
  const escaped = cleanedText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const ssml = `<speak version='1.0' xml:lang='ar-EG'><voice xml:lang='ar-EG' name='${voiceName}'><prosody rate='+4%'>${escaped}</prosody></voice></speak>`;

  try {
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'ChatEGY'
      },
      body: ssml,
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!r.ok) return null;
    const arrBuf = await r.arrayBuffer();
    if (arrBuf.byteLength > 200) {
      return {
        audioBase64: Buffer.from(arrBuf).toString('base64'),
        mimeType: 'audio/mpeg'
      };
    }
  } catch {
    // Fall through
  }
  return null;
}

// Zero-key Microsoft Edge Egyptian Neural TTS (ar-EG-ShakirNeural / ar-EG-SalmaNeural)
async function synthesizeWithEdgeEgyptian(cleanedText, safeVoice, timeoutMs = 7500) {
  const voiceName = safeVoice === 'Kore' ? 'ar-EG-SalmaNeural' : 'ar-EG-ShakirNeural';
  const run = async () => {
    const { EdgeTTS } = await import('edge-tts-universal');
    const tts = new EdgeTTS(cleanedText, voiceName, { rate: '+5%' });
    const result = await tts.synthesize();
    const arrBuf = await result.audio.arrayBuffer();
    if (arrBuf.byteLength > 200) {
      return {
        audioBase64: Buffer.from(arrBuf).toString('base64'),
        mimeType: 'audio/mpeg'
      };
    }
    return null;
  };
  try {
    return await Promise.race([
      run(),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
    ]);
  } catch {
    return null;
  }
}

async function synthesizeTtsBase64(rawText, voice, apiKey, timeoutMs = 14000, isOwnerOnly = false) {
  const cleaned = normalizeTextForTts(rawText);
  if (!cleaned) return null;

  const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : 'Puck';
  const cacheKey = `${isOwnerOnly ? 'owner' : 'std'}::${safeVoice}::${cleaned}`;
  if (ttsAudioCache.has(cacheKey)) {
    return ttsAudioCache.get(cacheKey);
  }

  let result = null;

  // All users: Ultra-expressive ElevenLabs v3 for conversational replies (<=450 chars)!
  // Long lectures/explanations (>450 chars) automatically fall back to Gemini/Azure TTS so credits aren't drained.
  if (cleaned.length <= 450) {
    result = await synthesizeWithElevenLabs(rawText, safeVoice, Math.max(timeoutMs, 16000));
  }

  // Standard (All users & Owner fallback): Gemini 3.8 / 2.5 Studio TTS (supports multi-key rotation!)
  if (!result) {
    result = await synthesizeWithGeminiTts(cleaned, safeVoice, apiKey, timeoutMs);
  }

  // Optional Azure Egyptian fallback if configured
  if (!result) {
    result = await synthesizeWithAzureEgyptian(cleaned, safeVoice, Math.min(timeoutMs, 10000));
  }

  // Zero-key Edge Egyptian Neural TTS fallback so voice note never fails
  if (!result) {
    result = await synthesizeWithEdgeEgyptian(cleaned, safeVoice, 6000);
  }

  if (result) {
    if (ttsAudioCache.size >= MAX_TTS_CACHE) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(cacheKey, result);
  }

  return result;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasServerKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/quota', async (req, res) => {
  const user = await authenticateRequest(req);
  const status = await getCreditStatus(req, user);
  return res.json({
    authenticated: Boolean(user),
    ...status,
    costs: {
      message: COST_MESSAGE,
      attachment: COST_ATTACHMENT,
      image: COST_AI_IMAGE,
      video: COST_AI_VIDEO
    },
    hasServerKey: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post('/api/reward-ad', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    const adKey = getAdRewardKey(req, user);
    const list = getAdRewardEntries(adKey);
    const now = Date.now();

    const lastClaim = list[list.length - 1]?.ts || 0;
    if (now - lastClaim < MIN_AD_INTERVAL_MS) {
      const status = await getCreditStatus(req, user);
      return res.status(429).json({
        quota: status,
        error: 'استنى لحظات بسيطة قبل ما تشوف إعلان تاني.'
      });
    }

    list.push({ ts: now, credits: AD_REWARD_CREDITS });
    adRewardsByKey.set(adKey, list);

    const updatedQuota = await getCreditStatus(req, user);
    return res.json({
      ok: true,
      added: AD_REWARD_CREDITS,
      message: `مبروك! اتضافلك +${AD_REWARD_CREDITS} كريدت مجاناً على رصيدك (شاهدت ${list.length} إعلان اليوم — بلا حدود!) 🎉`,
      quota: updatedQuota
    });
  } catch (err) {
    console.error('Reward ad error:', err);
    return res.status(500).json({ error: 'تعذر إضافة مكافأة الإعلان دلوقتي.' });
  }
});

async function sendTelegramAlert({ caption, imageBase64 = '', mimeType = 'image/jpeg', replyMarkup = null }) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
  const chatId = process.env.TELEGRAM_CHAT_ID || '';
  if (!botToken || !chatId) return false;

  try {
    if (imageBase64) {
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', String(caption || '').slice(0, 1000));
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
      const ext = mimeType.includes('png') ? 'png' : 'jpg';
      const blob = new Blob([Buffer.from(imageBase64, 'base64')], { type: mimeType || 'image/jpeg' });
      form.append('photo', blob, `instapay-receipt.${ext}`);

      const r = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(10000)
      });
      return r.ok;
    }

    const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: String(caption || '').slice(0, 4000),
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {})
      }),
      signal: AbortSignal.timeout(10000)
    });
    return r.ok;
  } catch (e) {
    console.error('Telegram alert error:', e?.message || e);
    return false;
  }
}

function resolveCreditsForOrder(planId, expectedAmountEgp) {
  const amt = Math.trunc(Number(expectedAmountEgp) || 0);
  if (planId === 'no_ads_40' && amt === 40) return 100;
  if (planId === 'vip_chat_100' && amt === 100) return 200;
  if (planId === 'starter_100' && amt === 100) return 1500;
  if (planId === 'pro_500' && amt === 500) return 9000;
  if (planId === 'creator_1000' && amt === 1000) return 22000;
  if (planId === 'vip_1500' && amt === 1500) return 45000;
  if (planId === 'lifetime_5000' && amt === 5000) return 999999;
  if (planId === 'extra_credits' && amt >= 10 && amt <= 10000 && amt % 10 === 0) {
    return amt * 10;
  }
  return 0;
}

app.post('/api/verify-instapay', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'لازم تسجّل دخولك بحساب Google الأول عشان نفعّل الكريدت لحسابك.' });
    }

    const {
      imageBase64 = '',
      mimeType = 'image/jpeg',
      expectedAmountEgp = 10,
      planId = 'extra_credits',
      kind = 'credits', // 'credits' | 'donation'
      displayName = '',
      message = ''
    } = req.body || {};

    if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length < 100) {
      return res.status(400).json({ error: 'ارفع صورة سكرين شوت واضحة لإيصال تحويل إنستاباي.' });
    }

    const expectedAmt = Math.trunc(Number(expectedAmountEgp) || 0);
    const creditsToGrant = kind === 'credits' ? resolveCreditsForOrder(planId, expectedAmt) : 0;
    if (kind === 'credits' && creditsToGrant <= 0) {
      return res.status(400).json({ error: 'الباقة أو المبلغ المختار غير صالح.' });
    }
    if (kind === 'donation' && (expectedAmt < 5 || expectedAmt > 100000)) {
      return res.status(400).json({ error: 'مبلغ التبرع لازم يكون 5 ج.م على الأقل.' });
    }

    const apiKey = getApiKey(req);
    if (!apiKey) {
      return res.status(401).json({ error: 'محرك التحقق مش مفعّل حالياً.' });
    }

    const imgHash = crypto.createHash('sha256').update(imageBase64).digest('hex').slice(0, 24);
    if (usedReceiptRefs.has(`hash:${imgHash}`)) {
      return res.status(409).json({
        verified: false,
        error: 'السكرين شوت ده تم استخدامه وتفعيله قبل كده! مينفعش ترفع نفس الإيصال مرتين.'
      });
    }

    const verifyPrompt = `You are a strict Egyptian InstaPay payment receipt fraud detector.
Inspect this uploaded screenshot carefully and return ONLY valid JSON (no markdown, no backticks):
{
  "isInstaPayReceipt": boolean,
  "statusSuccess": boolean,
  "recipientFound": "digits or handle seen as recipient, empty string if unclear",
  "recipientMatchesOwner": boolean,
  "amountEgp": number,
  "referenceNumber": "transaction reference number/ID if visible, else empty string",
  "senderInfo": "sender name or handle if visible",
  "dateText": "date/time text if visible",
  "confidence": number,
  "rejectionReasonAr": "short Egyptian Arabic reason if invalid, else empty string"
}
Rules:
- Target owner InstaPay mobile number is: ${INSTAPAY_OWNER_PHONE} (also matches +201149893734, 201149893734, or 0114 989 3734).
- Expected minimum amount: ${expectedAmt} EGP.
- Set recipientMatchesOwner=true ONLY if the recipient clearly shows ${INSTAPAY_OWNER_PHONE} (with or without +20/spaces).
- Set statusSuccess=true ONLY if the receipt clearly shows a completed/successful transfer ("Successful", "تم التحويل بنجاح", green checkmark, etc.) and NOT pending/failed/preview screen before sending.
- Set confidence from 0 to 100 based on how genuine and clear the receipt is.`;

    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: verifyPrompt },
              { inlineData: { mimeType, data: imageBase64 } }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 400,
          thinkingConfig: { thinkingLevel: 'LOW' }
        }
      }),
      signal: AbortSignal.timeout(18000)
    });

    if (!r.ok) {
      return res.status(503).json({ verified: false, error: 'تعذر فحص الصورة دلوقتي، جرب تاني أو ابعت الرقم يدوياً.' });
    }

    const json = await r.json().catch(() => ({}));
    const rawOut = json?.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

    let parsed = null;
    try {
      const cleaned = rawOut.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({
        verified: false,
        error: 'الصورة مش واضحة كفاية للفحص التلقائي — تأكد إنها سكرين شوت واضح لإيصال إنستاباي.'
      });
    }

    const cleanRecipient = String(parsed?.recipientFound || '').replace(/\D/g, '');
    const recipientOk =
      Boolean(parsed?.recipientMatchesOwner) ||
      cleanRecipient.endsWith(INSTAPAY_OWNER_PHONE) ||
      cleanRecipient.endsWith(INSTAPAY_OWNER_PHONE.slice(1));

    const foundAmount = Number(parsed?.amountEgp) || 0;
    const refId = String(parsed?.referenceNumber || '').trim();
    const confidence = Number(parsed?.confidence) || 0;

    if (!parsed?.isInstaPayReceipt || !parsed?.statusSuccess) {
      return res.status(400).json({
        verified: false,
        error: parsed?.rejectionReasonAr || 'الصورة مش إيصال تحويل ناجح من تطبيق إنستاباي (InstaPay).'
      });
    }

    if (!recipientOk) {
      return res.status(400).json({
        verified: false,
        error: `التحويل في الصورة مش رايح على رقم المطوّر ${INSTAPAY_OWNER_PHONE}. تأكد من الرقم المحوّل إليه!`
      });
    }

    if (foundAmount < expectedAmt) {
      return res.status(400).json({
        verified: false,
        error: `المبلغ في الإيصال (${foundAmount} ج.م) أقل من المطلوب (${expectedAmt} ج.م).`
      });
    }

    const existingSignedWallet = getRequestWalletPayload(req, user);
    const dedupeKey = refId ? `ref:${refId.toLowerCase()}` : `hash:${imgHash}`;
    if (
      usedReceiptRefs.has(dedupeKey) ||
      (existingSignedWallet?.refs || []).includes(dedupeKey)
    ) {
      return res.status(409).json({
        verified: false,
        error: 'رقم عملية إنستاباي ده تم استخدامه قبل كده! مينفعش تفعّل نفس التحويل مرتين.'
      });
    }

    const autoApproved = confidence >= 80;
    if (autoApproved) {
      usedReceiptRefs.add(`hash:${imgHash}`);
      usedReceiptRefs.add(dedupeKey);
    }

    let nextQuota = null;
    if (autoApproved && kind === 'credits') {
      const nextSigned = {
        uid: user.uid,
        credits: (existingSignedWallet?.credits || 0) + creditsToGrant,
        refs: [...(existingSignedWallet?.refs || []).slice(-25), dedupeKey]
      };
      nextQuota = await getCreditStatus(req, user, nextSigned);
    } else {
      nextQuota = await getCreditStatus(req, user);
    }

    // Notify Karim immediately on Telegram (with the InstaPay receipt photo attached!)
    const tgCaption =
      kind === 'donation'
        ? `❤️ <b>تبرع جديد لـ شات إيجي (إنستاباي)</b>\n👤 الاسم: ${displayName || user.email}\n💰 المبلغ: <b>${foundAmount} ج.م</b>\n🧾 رقم العملية: <code>${refId || 'غير ظاهر'}</code>\n💬 الرسالة: ${message || 'بدون'}\n🤖 فحص AI: ${autoApproved ? '✅ تم التحقق بنجاح' : '⚠️ يحتاج مراجعتك'}`
        : `💰 <b>شحن كريدت جديد (إنستاباي ${INSTAPAY_OWNER_PHONE})</b>\n👤 الإيميل: ${user.email}\n💵 المبلغ: <b>${foundAmount} ج.م</b> ← <b>+${creditsToGrant} كريدت</b>\n🧾 رقم العملية: <code>${refId || 'غير ظاهر'}</code>\n🤖 فحص AI: ${autoApproved ? '✅ تم التفعيل الفوري تلقائياً!' : '⚠️ يحتاج مراجعتك من لوحة المطوّر'}`;

    await sendTelegramAlert({
      caption: tgCaption,
      imageBase64,
      mimeType,
      replyMarkup: !autoApproved
        ? {
            inline_keyboard: [
              [
                { text: '✅ تمت المراجعة', callback_data: `ack:${user.uid.slice(0, 12)}` },
                { text: '🔗 افتح لوحة المطوّر', url: 'https://chategy.vercel.app' }
              ]
            ]
          }
        : null
    });

    return res.json({
      verified: true,
      autoApproved,
      amountEgp: foundAmount,
      creditsGranted: autoApproved && kind === 'credits' ? creditsToGrant : 0,
      referenceNumber: refId || `IP-${imgHash.slice(0, 8).toUpperCase()}`,
      senderInfo: parsed?.senderInfo || '',
      confidence,
      quota: nextQuota,
      message:
        kind === 'donation'
          ? `تم فحص إيصال التبرع بـ ${foundAmount} ج.م بنجاح وإرساله للمطوّر كريم لإضافتك في لوحة الشرف! ❤️`
          : autoApproved
            ? `تم التحقق من تحويل إنستاباي (${foundAmount} ج.م) وتنزيل +${creditsToGrant.toLocaleString()} كريدت على حسابك فوراً! 🎉⚡`
            : 'تم استلام الإيصال وإرساله للمطوّر كريم على تليجرام للمراجعة السريعة.'
    });
  } catch (err) {
    console.error('InstaPay verification error:', err);
    return res.status(500).json({ verified: false, error: 'حصلت مشكلة أثناء فحص الإيصال، جرب تاني.' });
  }
});

app.post('/api/notify-telegram', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) return res.status(401).json({ ok: false });
    const { kind = 'credits', amountEgp = 0, credits = 0, transferRef = '', displayName = '', message = '' } = req.body || {};
    const text =
      kind === 'donation'
        ? `❤️ <b>طلب تبرع جديد (إنستاباي)</b>\n👤 الاسم: ${displayName || user.email}\n💰 المبلغ: <b>${amountEgp} ج.م</b>\n🧾 الحساب/المرجع: <code>${transferRef}</code>\n💬 الرسالة: ${message || 'بدون'}`
        : `🔔 <b>طلب شحن كريدت يدوي (إنستاباي)</b>\n👤 الإيميل: ${user.email}\n💰 المبلغ: <b>${amountEgp} ج.م</b> ← <b>+${credits} كريدت</b>\n🧾 الحساب/المرجع: <code>${transferRef}</code>`;
    const sent = await sendTelegramAlert({
      caption: text,
      replyMarkup: {
        inline_keyboard: [[{ text: '🔗 افتح لوحة المطوّر للتفعيل', url: 'https://chategy.vercel.app' }]]
      }
    });
    return res.json({ ok: true, sent });
  } catch {
    return res.json({ ok: false });
  }
});

app.post('/api/telegram-webhook', async (req, res) => {
  try {
    const cb = req.body?.callback_query;
    const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
    if (cb?.id && botToken) {
      await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: cb.id,
          text: 'تم تسجيل المراجعة ✅ افتح لوحة المطوّر في ChatEGY عند الحاجة.'
        })
      }).catch(() => {});
    }
    return res.json({ ok: true });
  } catch {
    return res.json({ ok: true });
  }
});

// ==================== Direct Visa / Mastercard / Meeza (Paymob Egypt) ====================
function getPaymobConfig() {
  const secretKey = (process.env.PAYMOB_SECRET_KEY || '').trim();
  const publicKey = (process.env.PAYMOB_PUBLIC_KEY || '').trim();
  const integrationId = Number((process.env.PAYMOB_INTEGRATION_ID || '').trim() || 0);
  const hmacSecret = (process.env.PAYMOB_HMAC_SECRET || '').trim();
  const enabled = Boolean(secretKey && publicKey && integrationId > 0);
  return { enabled, secretKey, publicKey, integrationId, hmacSecret };
}

function signOrderPayload(obj) {
  const secret = process.env.PAYMOB_HMAC_SECRET || process.env.GEMINI_API_KEY || 'chategy-order-secret';
  const body = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyOrderPayload(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const secret = process.env.PAYMOB_HMAC_SECRET || process.env.GEMINI_API_KEY || 'chategy-order-secret';
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// Official Paymob HMAC-SHA512 verification (works for both redirect query params and webhook obj)
function verifyPaymobHmac(params, hmacSecret) {
  if (!hmacSecret || !params || !params.hmac) return false;
  const pick = (flatKey, nestedPath) => {
    if (params[flatKey] !== undefined && params[flatKey] !== null) return String(params[flatKey]);
    if (nestedPath) {
      let cur = params;
      for (const seg of nestedPath) {
        if (cur == null) return '';
        cur = cur[seg];
      }
      if (cur !== undefined && cur !== null) return String(cur);
    }
    return '';
  };

  const concatenated = [
    pick('amount_cents', ['amount_cents']),
    pick('created_at', ['created_at']),
    pick('currency', ['currency']),
    pick('error_occured', ['error_occured']),
    pick('has_parent_transaction', ['has_parent_transaction']),
    pick('id', ['id']),
    pick('integration_id', ['integration_id']),
    pick('is_3d_secure', ['is_3d_secure']),
    pick('is_auth', ['is_auth']),
    pick('is_capture', ['is_capture']),
    pick('is_refunded', ['is_refunded']),
    pick('is_standalone_payment', ['is_standalone_payment']),
    pick('is_voided', ['is_voided']),
    pick('order', ['order', 'id']),
    pick('owner', ['owner']),
    pick('pending', ['pending']),
    pick('source_data.pan', ['source_data', 'pan']),
    pick('source_data.sub_type', ['source_data', 'sub_type']),
    pick('source_data.type', ['source_data', 'type']),
    pick('success', ['success'])
  ].join('');

  const computed = crypto.createHmac('sha512', hmacSecret).update(concatenated).digest('hex');
  const received = String(params.hmac).toLowerCase();
  if (computed.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(received));
}

app.get('/api/payments/config', (_req, res) => {
  const pm = getPaymobConfig();
  return res.json({
    cardEnabled: pm.enabled,
    provider: 'paymob'
  });
});

app.post('/api/paymob/create-checkout', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'لازم تسجّل دخولك بحساب Google الأول عشان تدفع بالفيزا.' });
    }

    const pm = getPaymobConfig();
    if (!pm.enabled) {
      return res.status(503).json({
        code: 'CARD_NOT_CONFIGURED',
        error: 'الدفع المباشر بالفيزا (Paymob) لسه مش مفعّل بمفاتيح الحساب. استخدم إنستاباي حالياً أو فعّل مفاتيح Paymob في Vercel.'
      });
    }

    const {
      kind = 'credits',
      planId = 'extra_credits',
      amountEgp = 10,
      displayName = '',
      message = ''
    } = req.body || {};

    const cleanAmt = Math.trunc(Number(amountEgp) || 0);
    const credits = kind === 'credits' ? resolveCreditsForOrder(planId, cleanAmt) : 0;
    if (kind === 'credits' && credits <= 0) {
      return res.status(400).json({ error: 'الباقة أو المبلغ المختار غير صالح.' });
    }
    if (kind === 'donation' && (cleanAmt < 5 || cleanAmt > 100000)) {
      return res.status(400).json({ error: 'أقل مبلغ للتبرع بالفيزا هو 5 ج.م.' });
    }

    const amountCents = cleanAmt * 100;
    const proto = (req.headers['x-forwarded-proto'] || 'https').toString().split(',')[0];
    const host = (req.headers['x-forwarded-host'] || req.headers.host || 'chategy.vercel.app').toString().split(',')[0];
    const origin = `${proto}://${host}`;

    const orderToken = signOrderPayload({
      uid: user.uid,
      email: user.email || '',
      kind,
      planId,
      amountEgp: cleanAmt,
      credits,
      displayName: String(displayName || user.displayName || '').slice(0, 80),
      message: String(message || '').slice(0, 140),
      iat: Date.now()
    });

    const fullName = String(displayName || user.displayName || 'ChatEGY User').trim();
    const [firstName, ...restName] = fullName.split(/\s+/);
    const lastName = restName.join(' ') || 'User';

    const itemName =
      kind === 'donation'
        ? `تبرع لدعم شات إيجي (${cleanAmt} ج.م)`
        : `شحن +${credits.toLocaleString()} كريدت — شات إيجي`;

    const intentionRes = await fetch('https://accept.paymob.com/v1/intention/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${pm.secretKey}`
      },
      body: JSON.stringify({
        amount: amountCents,
        currency: 'EGP',
        payment_methods: [pm.integrationId],
        items: [
          {
            name: itemName.slice(0, 50),
            amount: amountCents,
            description: itemName.slice(0, 120),
            quantity: 1
          }
        ],
        billing_data: {
          first_name: firstName.slice(0, 40) || 'ChatEGY',
          last_name: lastName.slice(0, 40) || 'User',
          email: user.email || 'user@chategy.app',
          phone_number: '+201000000000',
          country: 'EG',
          city: 'Cairo',
          street: 'NA',
          building: 'NA',
          floor: 'NA',
          apartment: 'NA'
        },
        special_reference: `chategy_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        notification_url: `${origin}/api/paymob/webhook`,
        redirection_url: `${origin}/?paymob_return=1&order=${encodeURIComponent(orderToken)}`,
        extras: {
          uid: user.uid,
          email: user.email || '',
          kind,
          planId,
          credits,
          amountEgp: cleanAmt
        }
      }),
      signal: AbortSignal.timeout(15000)
    });

    const data = await intentionRes.json().catch(() => ({}));
    if (!intentionRes.ok || !data?.client_secret) {
      console.error('Paymob intention error:', intentionRes.status, data);
      return res.status(502).json({
        error: 'تعذر فتح صفحة الدفع بالفيزا دلوقتي. تأكد من إعدادات Paymob أو استخدم إنستاباي.'
      });
    }

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(pm.publicKey)}&clientSecret=${encodeURIComponent(data.client_secret)}`;
    return res.json({ checkoutUrl, intentionId: data.id || '' });
  } catch (err) {
    console.error('Paymob create-checkout error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة أثناء تجهيز الدفع بالفيزا.' });
  }
});

app.post('/api/paymob/verify-return', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ verified: false, error: 'سجّل دخولك بنفس حساب Google لتأكيد العملية.' });
    }

    const pm = getPaymobConfig();
    const { orderToken = '', params = {} } = req.body || {};
    const order = verifyOrderPayload(orderToken);
    if (!order || order.uid !== user.uid) {
      return res.status(400).json({ verified: false, error: 'بيانات الطلب غير صالحة.' });
    }

    const isSuccess = String(params.success).toLowerCase() === 'true';
    if (!isSuccess) {
      return res.status(400).json({ verified: false, error: 'لم تكتمل عملية الدفع بالفيزا. لم يتم خصم أي مبلغ.' });
    }

    if (pm.hmacSecret && !verifyPaymobHmac(params, pm.hmacSecret)) {
      return res.status(403).json({ verified: false, error: 'فشل التحقق الأمني من توقيع Paymob (HMAC).' });
    }

    const txnId = String(params.id || '').trim();
    const paidCents = Number(params.amount_cents || 0);
    if (!txnId || paidCents < order.amountEgp * 100) {
      return res.status(400).json({ verified: false, error: 'المبلغ المدفوع لا يطابق قيمة الطلب.' });
    }

    const dedupeKey = `paymob:${txnId}`;
    const existingSignedWallet = getRequestWalletPayload(req, user);
    if (usedReceiptRefs.has(dedupeKey) || (existingSignedWallet?.refs || []).includes(dedupeKey)) {
      const currentQuota = await getCreditStatus(req, user);
      return res.json({
        verified: true,
        alreadyProcessed: true,
        kind: order.kind,
        amountEgp: order.amountEgp,
        creditsGranted: order.credits,
        quota: currentQuota,
        message: 'تم تفعيل عملية الفيزا دي بالفعل على حسابك ✅'
      });
    }

    usedReceiptRefs.add(dedupeKey);
    let nextQuota = null;
    if (order.kind === 'credits' && order.credits > 0) {
      const nextSigned = {
        uid: user.uid,
        credits: (existingSignedWallet?.credits || 0) + order.credits,
        refs: [...(existingSignedWallet?.refs || []).slice(-25), dedupeKey]
      };
      nextQuota = await getCreditStatus(req, user, nextSigned);
    } else {
      nextQuota = await getCreditStatus(req, user);
    }

    const cardBrand = String(params['source_data.sub_type'] || 'Visa/Card');
    const tgCaption =
      order.kind === 'donation'
        ? `💳❤️ <b>تبرع مباشر بالفيزا (Paymob)!</b>\n👤 الاسم: ${order.displayName || user.email}\n💰 المبلغ: <b>${order.amountEgp} ج.م</b> (${cardBrand})\n🧾 رقم العملية: <code>${txnId}</code>\n💬 الرسالة: ${order.message || 'بدون'}`
        : `💳⚡ <b>شحن فوري بالفيزا (Paymob)!</b>\n👤 الإيميل: ${user.email}\n💰 المبلغ: <b>${order.amountEgp} ج.م</b> (${cardBrand}) ← <b>+${order.credits.toLocaleString()} كريدت</b>\n🧾 رقم العملية: <code>${txnId}</code>\n✅ تم التفعيل تلقائياً 100%!`;

    await sendTelegramAlert({ caption: tgCaption });

    return res.json({
      verified: true,
      kind: order.kind,
      amountEgp: order.amountEgp,
      creditsGranted: order.credits,
      displayName: order.displayName || user.displayName || '',
      messageText: order.message || '',
      txnId,
      quota: nextQuota,
      message:
        order.kind === 'donation'
          ? `شكراً يا بطل! تم استلام تبرعك بالفيزا (${order.amountEgp} ج.م) بنجاح! ❤️`
          : `تم الدفع بالفيزا (${order.amountEgp} ج.م) وتنزيل +${order.credits.toLocaleString()} كريدت على حسابك فوراً! 🎉💳`
    });
  } catch (err) {
    console.error('Paymob verify-return error:', err);
    return res.status(500).json({ verified: false, error: 'حصلت مشكلة أثناء تأكيد عملية الفيزا.' });
  }
});

app.post('/api/paymob/webhook', async (req, res) => {
  try {
    const pm = getPaymobConfig();
    const obj = req.body?.obj || {};
    const hmac = req.query?.hmac || req.body?.hmac || '';
    if (pm.hmacSecret && !verifyPaymobHmac({ ...obj, hmac }, pm.hmacSecret)) {
      return res.status(403).json({ ok: false });
    }
    if (obj.success === true) {
      const egp = Math.round(Number(obj.amount_cents || 0) / 100);
      const txnId = String(obj.id || '');
      const email = obj?.order?.shipping_data?.email || obj?.payment_key_claims?.billing_data?.email || '';
      if (txnId && !usedReceiptRefs.has(`paymob_wh:${txnId}`)) {
        usedReceiptRefs.add(`paymob_wh:${txnId}`);
        await sendTelegramAlert({
          caption: `💳✅ <b>تأكيد بنك (Paymob Webhook)</b>\n💰 المبلغ: <b>${egp} ج.م</b>\n👤 الإيميل: ${email || 'مستخدم'}\n🧾 رقم العملية: <code>${txnId}</code>`
        });
      }
    }
    return res.json({ ok: true });
  } catch {
    return res.json({ ok: true });
  }
});

function classifyUserIntent(rawText, mode, hasAttachments, liveVoice) {
  if (!rawText || hasAttachments || liveVoice) return 'chat';
  const text = String(rawText).trim();
  if (!text) return 'chat';

  // Video-game phrase ("لعبة فيديو" / "فيديو جيم" / "video game") is a GAME, not a video clip
  const isVideoGamePhrase =
    /(?:لعبه|لعبة|العاب|ألعاب)\s*(?:فيديو|فديو)|(?:فيديو|فديو)\s*جيم|video\s*game/i.test(text);

  // Explicit request for an image/video ABOUT a game ("صورة لعبة" / "فيديو عن لعبة") is media, NOT a game
  const mediaAboutGame =
    /(?:صوره|صورة|لوحه|لوحة|فيديو|فديو|بوستر|لوجو|شعار|خلفيه|خلفية)\s*(?:ل|عن|من|في|لـ)?\s*(?:لعبه|لعبة|جيم)/i.test(text);

  // 1. Video generation is disabled; treat video questions as normal chat or game requests

  // 2. Explicit IMAGE intent (works with or without verb, even if currently in Games tab!)
  const explicitImage =
    /(?:ارسم|رسم|اصنع|صنع|اعمل|عمل|ولد|ولّد|توليد|صمم|سوي|عايز|ابني|هات|ابعت|انشئ|أنشئ|تخيل|generate|create|draw|make)\s*(?:لي|لى|لنا|لينا|ي|ى)?\s*(?:كمان\s+|دلوقتي\s+|بسرعة\s+)?(?:صوره|صورة|صور|لوحه|لوحة|بوستر|لوجو|شعار|خلفيه|خلفية|image|picture|photo|poster|logo|art)/i.test(text) ||
    /^(?:صوره|صورة|لوحه|لوحة|ارسم|رسم|لوجو|بوستر|خلفية|خلفيه|draw|image|photo)\b/i.test(text) ||
    /(?:صوره|صورة)\s*(?:بالذكاء|ذكاء\s*اصطناعي|ai|عن|ل|لـ)/i.test(text);
  if (explicitImage) return 'image';

  // 3. Explicit GAME intent
  const explicitGame =
    !mediaAboutGame &&
    (isVideoGamePhrase ||
      /(?:اصنع|صنع|اعمل|عمل|سوي|ابني|صمم|عايز|طور|طوّر|برمج|هات|انشئ|أنشئ|generate|create|build|make)\s*(?:لي|لى|لنا|لينا|ي|ى)?\s*(?:كمان\s+|دلوقتي\s+|بسرعة\s+)?(?:لعبه|لعبة|جيم|\bgame\b)/i.test(text) ||
      /^(?:لعبه|لعبة|game)\b/i.test(text) ||
      mode === 'games');
  if (explicitGame) return 'game';

  // 4. Media studio mode defaults to image generation for plain visual prompts
  if (mode === 'media') return 'image';

  return 'chat';
}

function resolveImageUrl(img) {
  if (!img) return null;
  if (img.dataUrl) return img.dataUrl;
  if (img.base64 && img.mimeType) return `data:${img.mimeType};base64,${img.base64}`;
  if (img.directUrl) return img.directUrl;
  return null;
}

async function planVideoStoryboard(cleanPrompt, apiKey) {
  const keys = getGeminiKeys(apiKey);
  if (!keys.length) return null;

  const directorPrompt = `You are a cinema director creating a 3-shot widescreen 16:9 AI video storyboard for the user's exact request.
Return ONLY valid JSON (no markdown, no backticks):
{
  "scenes": [
    "Shot 1 (wide establishing shot in English, 35-65 words, exact details requested by user, photorealistic cinema photography, 16:9)",
    "Shot 2 (dynamic medium/action shot in English, 35-65 words, SAME subject/clothes/setting progressing the action)",
    "Shot 3 (dramatic close-up or finale shot in English, 35-65 words, SAME subject/clothes/setting)"
  ],
  "narrationAr": "تعليق صوتي سينمائي شيّق بالمصري (جملتين أو 3 جمل قصيرة تحكي المشهد بحماس بدون مقدمات مملة)"
}
CRITICAL RULES:
- Strictly keep EVERY exact detail the user asked for across all 3 shots (same character, outfit, colors, vehicle, place, action).
- NEVER invent unrelated weird things or random text.

User video idea: ${cleanPrompt}`;

  const models = [
    cachedWorkingModel,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash'
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);

  for (const key of keys) {
    for (const rawModelId of models) {
      const cleanId = String(rawModelId).replace(/^models\//, '');
      try {
        const generationConfig = {
          responseMimeType: 'application/json',
          maxOutputTokens: 900
        };
        if (cleanId.includes('flash-lite')) {
          generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
        } else if (cleanId.includes('gemini-3.')) {
          generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
        }
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:generateContent`;
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: directorPrompt }] }],
            generationConfig
          }),
          signal: AbortSignal.timeout(12000)
        });
        if (!r.ok) continue;
        const j = await r.json().catch(() => ({}));
        const raw = j?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim();
        if (!raw) continue;
        const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
        if (Array.isArray(parsed?.scenes) && parsed.scenes.length >= 2) {
          return {
            scenes: parsed.scenes.slice(0, 3).map((s) => String(s || '').trim()).filter(Boolean),
            narrationAr: String(parsed.narrationAr || '').trim()
          };
        }
      } catch {
        // Try next model/key
      }
    }
  }
  return null;
}

async function generateVideoData(cleanPrompt, voice, apiKey) {
  // ChatEGY AI Cinema Engine: 3 sequential 16:9 HD AI shots + custom Egyptian Arabic voiceover!
  const plan = await planVideoStoryboard(cleanPrompt, apiKey);
  let scenePrompts = plan?.scenes || [];
  if (scenePrompts.length < 2) {
    const baseEn = await translatePromptToEnglish(cleanPrompt, apiKey);
    scenePrompts = [
      `Cinematic wide establishing movie shot, 16:9 widescreen, sharp focus, dramatic lighting: ${baseEn}`,
      `Cinematic dynamic medium action shot, 16:9 widescreen, shallow depth of field, movie still: ${baseEn}`,
      `Cinematic dramatic finale close-up shot, 16:9 widescreen, golden volumetric lighting, 4k film grain: ${baseEn}`
    ];
  }

  const narrationText =
    plan?.narrationAr ||
    `استعد للمشهد ده! ${cleanPrompt}.`;

  const [imgResults, audioObj] = await Promise.all([
    Promise.all(
      scenePrompts.map((sp) =>
        generateImageBuffer(sp, apiKey, {
          skipTranslation: true,
          width: 1024,
          height: 576
        }).catch(() => null)
      )
    ),
    synthesizeTtsBase64(narrationText, voice, apiKey, 10000).catch(() => null)
  ]);

  const frames = imgResults.map((img) => resolveImageUrl(img)).filter(Boolean);
  if (!frames.length) return null;

  return {
    type: 'motion_storyboard',
    frames,
    caption: cleanPrompt,
    audioUrl: audioObj ? `data:${audioObj.mimeType};base64,${audioObj.audioBase64}` : null
  };
}

app.post('/api/chat', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    const {
      messages,
      mode = 'general',
      tone = 'egyptian',
      voice = 'Puck',
      attachments = [],
      liveVoice = false
    } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'لازم تبعت رسالة واحدة على الأقل.' });
    }

    const validAttachments = Array.isArray(attachments) ? attachments.slice(0, 4) : [];
    const nonScreenAtts = validAttachments.filter((a) => a && !a.isScreenFrame);
    const rawMessages = messages
      .slice(-20)
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0);
    const lastUserText = rawMessages[rawMessages.length - 1]?.text || '';
    const safeMode = MODE_PROMPTS[mode] ? mode : 'general';

    const userIntent = classifyUserIntent(
      lastUserText,
      safeMode,
      validAttachments.length > 0,
      Boolean(liveVoice)
    );

    // Also detect follow-up edits right after a generated AI image or AI video (e.g. "خلي فيه راجل راكب فوقه")
    let resolvedMediaIntent = userIntent === 'video' || userIntent === 'image' ? userIntent : null;
    let effectiveMediaPrompt = lastUserText;

    if (!resolvedMediaIntent && !liveVoice && validAttachments.length === 0 && rawMessages.length >= 2) {
      const prevModelMsg = [...rawMessages].slice(0, -1).reverse().find((m) => m.role === 'model')?.text || '';
      const prevUserMsg = [...rawMessages].slice(0, -1).reverse().find((m) => m.role === 'user')?.text || '';
      const looksLikeEditFollowUp =
        /^(?:خلي|خلّي|خليه|خليها|خليهم|ضيف|أضف|اضف|حط|حطلي|زود|زوّد|شيل|احذف|غيّر|غير|عدّل|عدل|بدّل|بدل|اعمله|اعملها|ارسم|كمان|مع|بس|خلى|خليه|make it|add|put|change|edit)/i.test(
          lastUserText.trim()
        ) && lastUserText.trim().length <= 220;

      if (looksLikeEditFollowUp) {
        const prevWasImage =
          prevUserMsg.startsWith('🎨') || prevModelMsg.includes('صورتك المولّدة');
        const prevWasVideo =
          prevUserMsg.startsWith('🎬') || prevModelMsg.includes('الفيديو المولّد');
        if (prevWasImage) {
          resolvedMediaIntent = 'image';
          const cleanPrev = prevUserMsg.replace(/^🎨\s*/, '').trim();
          effectiveMediaPrompt = `${cleanPrev} — مع التعديل المطلوب: ${lastUserText}`;
        } else if (prevWasVideo) {
          resolvedMediaIntent = 'video';
          const cleanPrev = prevUserMsg.replace(/^🎬\s*/, '').trim();
          effectiveMediaPrompt = `${cleanPrev} — مع التعديل المطلوب: ${lastUserText}`;
        }
      }
    }

    const mediaIntent = resolvedMediaIntent;

    const totalCost =
      mediaIntent === 'video'
        ? COST_AI_VIDEO
        : mediaIntent === 'image'
          ? COST_AI_IMAGE
          : COST_MESSAGE + nonScreenAtts.length * COST_ATTACHMENT;

    const status = await getCreditStatus(req, user);
    if (!status.isUnlimited) {
      if (status.isGuest && nonScreenAtts.length > 0) {
        return res.status(403).json({
          code: 'GUEST_NO_ATTACHMENTS',
          quota: status,
          error: 'رفع الصور والمستندات متاح بعد تسجيل الدخول بحساب Google.'
        });
      }
      if (status.credits < totalCost) {
        const waitText = status.nextResetMs > 0 ? ` أو استنى ${formatRemainingWait(status.nextResetMs)}` : '';
        return res.status(429).json({
          code: 'INSUFFICIENT_CREDITS',
          quota: status,
          error: status.isGuest
            ? 'رصيد الزائر خلص (100 كريدت مدى الحياة). سجّل دخولك بحساب Google أو اشحن باقة كريدت عشان تكمّل!'
            : `رصيد الكريدت خلص (${status.credits} كريدت متبقي، والعملية دي بتحتاج ${totalCost}). اشحن باقة كريدت من القائمة${waitText}!`
        });
      }
    }

    const apiKey = getApiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        code: 'MISSING_API_KEY',
        error: 'مفتاح تشغيل شات إيجي مش مفعّل لسه.'
      });
    }

    // Server-side automatic AI Image / Video generation when asked naturally in chat!
    if (mediaIntent === 'image') {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      const img = await generateImageBuffer(effectiveMediaPrompt, apiKey);
      const imageUrl = resolveImageUrl(img);
      if (!imageUrl) {
        res.write(`data: ${JSON.stringify({ error: 'تعذر توليد الصورة دلوقتي، جرب وصف تاني أو بعد لحظات.' })}\n\n`);
        return res.end();
      }
      const updatedQuota = await chargeCredits(req, user, COST_AI_IMAGE);
      res.write(
        `data: ${JSON.stringify({
          token: 'اتفضل يا فنان! دي صورتك المولّدة بالذكاء الاصطناعي من شات إيجي 🎨✨',
          generatedImageUrl: imageUrl
        })}\n\n`
      );
      res.write(`data: ${JSON.stringify({ done: true, quota: updatedQuota })}\n\n`);
      return res.end();
    }

    if (mediaIntent === 'video') {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      const videoData = await generateVideoData(effectiveMediaPrompt, voice, apiKey);
      if (!videoData) {
        res.write(`data: ${JSON.stringify({ error: 'تعذر تجهيز الفيديو دلوقتي، جرب تاني بعد لحظات.' })}\n\n`);
        return res.end();
      }
      const updatedQuota = await chargeCredits(req, user, COST_AI_VIDEO);
      res.write(
        `data: ${JSON.stringify({
          token: 'جاهز يا بطل! اضغط تشغيل عشان تتفرج على الفيديو المولّد بالذكاء الاصطناعي وتقدر تحمّله كمان 🎬🔥',
          generatedVideo: videoData
        })}\n\n`
      );
      res.write(`data: ${JSON.stringify({ done: true, quota: updatedQuota })}\n\n`);
      return res.end();
    }

    const safeTone = TONE_PROMPTS[tone] ? tone : 'egyptian';
    const liveVoiceCue = liveVoice
      ? '\n\nملاحظة لايف فويس: المستخدم بيكلمك صوتياً مباشرة — خلي ردك طبيعي، قصير نسبياً (2-4 جمل سريعة وممتعة)، مصري مرح، واكتب اسمك "شات إيجي" بالعربي عشان يتنطق صح!'
      : '';

    const contents = [];
    for (const m of rawMessages) {
      const role = m.role === 'model' ? 'model' : 'user';
      const text = m.text.slice(0, 8000);
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += `\n${text}`;
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }

    if (validAttachments.length > 0) {
      let targetTurn = contents[contents.length - 1];
      if (!targetTurn || targetTurn.role !== 'user') {
        targetTurn = { role: 'user', parts: [{ text: 'شوف المرفق ده واشرحلي بالمصري.' }] };
        contents.push(targetTurn);
      }

      for (const att of validAttachments) {
        if (!att || typeof att !== 'object') continue;
        if (att.kind === 'inline' && typeof att.data === 'string' && typeof att.mimeType === 'string') {
          targetTurn.parts.push({
            inlineData: { mimeType: att.mimeType, data: att.data }
          });
        } else if (att.kind === 'text' && typeof att.content === 'string') {
          const safeName = String(att.name || 'file').slice(0, 100);
          targetTurn.parts.push({
            text: `\n--- محتوى الملف (${safeName}) ---\n${att.content.slice(0, 20000)}\n--- نهاية الملف ---`
          });
        }
      }
    }

    if (contents.length === 0) {
      return res.status(400).json({ error: 'محتوى الرسالة فاضي.' });
    }

    const effectiveMode =
      userIntent === 'game' ? 'games' : userIntent === 'tutor' ? 'tutor' : safeMode;
    const isDeepStudyRequest =
      !liveVoice &&
      effectiveMode !== 'games' &&
      (nonScreenAtts.length > 0 ||
        /(?:سلايد|محاضر|محاضره|محاضرة|منهج|اشرح|شرح|فهمني|فهّمني|لخص|ملخص|مذاكر|مذاكره|امتحان|بروتوكول|جداول|مقارن|slide|lecture|chapter|explain|study|summary|exam|notes)/i.test(
          lastUserText
        ));

    const studyBoost = isDeepStudyRequest ? `\n${LECTURE_PROFESSOR_PROMPT}` : '';
    const effectiveSystemInstruction = `${MODE_PROMPTS[effectiveMode]}${studyBoost}\n${DEVELOPER_IDENTITY}\n\nتعليمات الأسلوب:\n${TONE_PROMPTS[safeTone]}${liveVoiceCue}`;

    const needsStructuredOutput =
      effectiveMode === 'games' ||
      effectiveMode === 'tutor' ||
      effectiveMode === 'coder' ||
      isDeepStudyRequest;

    const safetySettings = [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
    ];

    // Prioritize strongest Flash models for deep lecture/slide explanations so it never gives shallow 2-line answers!
    const candidateModels = (
      isDeepStudyRequest
        ? [
            'gemini-3.8-flash',
            'gemini-3.6-flash',
            'gemini-2.5-flash',
            process.env.GEMINI_MODEL,
            cachedWorkingModel,
            'gemini-3.5-flash-lite',
            'gemini-3.1-flash-lite'
          ]
        : [
            process.env.GEMINI_MODEL,
            cachedWorkingModel,
            'gemini-3.5-flash-lite',
            'gemini-3.8-flash',
            'gemini-3.6-flash',
            'gemini-2.5-flash',
            'gemini-3.1-flash-lite',
            'gemini-helium'
          ]
    ).filter((v, i, arr) => v && arr.indexOf(v) === i);

    const buildRequestBody = (cleanId, includeThinking = true) => {
      const generationConfig = {
        maxOutputTokens: isDeepStudyRequest
          ? 16384
          : effectiveMode === 'games'
            ? 12000
            : needsStructuredOutput
              ? 8192
              : 4096
      };

      if (includeThinking) {
        if (cleanId.includes('flash-lite')) {
          generationConfig.thinkingConfig = {
            thinkingLevel: needsStructuredOutput ? 'LOW' : 'MINIMAL'
          };
        } else if (cleanId.includes('gemini-3.')) {
          generationConfig.thinkingConfig = {
            thinkingLevel: 'LOW'
          };
        }
      }

      if (!cleanId.includes('3.5-flash-lite')) {
        generationConfig.temperature = effectiveMode === 'coder' || effectiveMode === 'games' ? 0.45 : 0.78;
        generationConfig.topP = 0.95;
      }

      return JSON.stringify({
        system_instruction: { parts: [{ text: effectiveSystemInstruction }] },
        contents,
        safetySettings,
        generationConfig
      });
    };

    const openStream = async (modelId) => {
      const cleanId = modelId.replace(/^models\//, '');
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:streamGenerateContent?alt=sse`;
      for (const includeThinking of [true, false]) {
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: buildRequestBody(cleanId, includeThinking),
            signal: AbortSignal.timeout(45000)
          });
          if (!r.ok) {
            const json = await r.json().catch(() => ({}));
            const msg = json?.error?.message || 'unknown';
            console.error(`Model ${cleanId} failed (${r.status}):`, msg);
            if (r.status === 400 && includeThinking && !/api key/i.test(msg)) {
              continue;
            }
            return { ok: false, status: r.status, data: json, modelId: cleanId };
          }
          return { ok: true, status: r.status, response: r, modelId: cleanId };
        } catch (e) {
          console.error('Model timeout/fetch error:', cleanId, e?.name || e?.message);
          return { ok: false, status: 503, data: { error: { message: 'timeout' } }, modelId: cleanId };
        }
      }
      return { ok: false, status: 502, data: {}, modelId: cleanId };
    };

    let result = null;
    for (const candidate of candidateModels) {
      result = await openStream(candidate);
      if (result.ok) {
        cachedWorkingModel = result.modelId;
        break;
      }
      const errMsg = String(result?.data?.error?.message || '');
      if (result.status === 401 || result.status === 403 || /api key/i.test(errMsg)) break;
    }

    if (!result || !result.ok || !result.response?.body) {
      const rawStatus = result?.status || 502;
      const errMsg = String(result?.data?.error?.message || '');
      const isBadKey = rawStatus === 401 || rawStatus === 403 || /api key/i.test(errMsg);
      const statusCode = isBadKey ? 401 : rawStatus;
      return res.status(statusCode).json({
        code: isBadKey ? 'INVALID_API_KEY' : 'UPSTREAM_ERROR',
        error: isBadKey
          ? 'مفتاح تشغيل شات إيجي غير صحيح أو منتهي.'
          : rawStatus === 429
            ? 'محرك شات إيجي عليه ضغط لحظي، استنى 10 ثواني وجرب تاني.'
            : 'حصلت مشكلة مؤقتة في محرك شات إيجي. جرب تاني بعد لحظات.'
      });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const reader = result.response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let sentAnyText = false;
    let streamedText = '';
    let lastFinishReason = '';

    const emitSseLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try {
        const parsed = JSON.parse(payload);
        const cand = parsed?.candidates?.[0];
        if (cand?.finishReason) lastFinishReason = cand.finishReason;
        const chunkText = cand?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('');
        if (chunkText) {
          sentAnyText = true;
          streamedText += chunkText;
          res.write(`data: ${JSON.stringify({ token: chunkText })}\n\n`);
        }
      } catch {
        // Ignore partial SSE frames
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        emitSseLine(rawLine);
      }
    }

    // Flush decoder & any remaining trailing SSE line so the final word is never dropped
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const rawLine of buffer.split(/\r?\n/)) {
        emitSseLine(rawLine);
      }
    }

    // Auto-recover if upstream cut off mid-word (e.g. false-positive SAFETY or stream drop!)
    const abortedMidWord =
      (lastFinishReason && lastFinishReason !== 'STOP' && lastFinishReason !== 'MAX_TOKENS') ||
      (!lastFinishReason && streamedText.length > 0 && streamedText.length < 40);

    if (abortedMidWord) {
      const fallbackModel = result.modelId === 'gemini-3.8-flash' ? 'gemini-3.5-flash-lite' : 'gemini-3.8-flash';
      try {
        const fbEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(fallbackModel)}:generateContent`;
        const fbResp = await fetch(fbEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: buildRequestBody(fallbackModel, true),
          signal: AbortSignal.timeout(25000)
        });
        if (fbResp.ok) {
          const fbJson = await fbResp.json().catch(() => ({}));
          const recovered = fbJson?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (recovered) {
            sentAnyText = true;
            res.write(`data: ${JSON.stringify({ replaceText: recovered })}\n\n`);
          }
        }
      } catch {
        // Ignore fallback recovery error
      }
    }

    const updatedQuota = sentAnyText ? await chargeCredits(req, user, totalCost) : status;
    res.write(`data: ${JSON.stringify({ done: true, quota: updatedQuota })}\n\n`);
    return res.end();
  } catch (err) {
    console.error('Chat API error:', err);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'حصل خطأ غير متوقع في السيرفر.' });
    }
    res.write(`data: ${JSON.stringify({ error: 'انقطع الاتصال أثناء الكتابة.' })}\n\n`);
    return res.end();
  }
});

// Universal Speech-to-Text via Gemini Audio REST API (works on Android APK WebView, iOS, and all browsers!)
app.post('/api/transcribe', async (req, res) => {
  try {
    const rawB64 = String(req.body?.audioBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    if (!rawB64 || rawB64.length < 200 || rawB64.length > 8_000_000) {
      return res.status(400).json({ text: '', error: 'مفيش صوت واضح اتسجّل.' });
    }

    const keys = getGeminiKeys(getApiKey(req));
    if (!keys.length) {
      return res.status(503).json({ text: '', error: 'الخدمة مشغولة لحظة.' });
    }

    const sttModels = [
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-2.0-flash',
      'gemini-3.1-flash-lite'
    ];
    let transcript = '';

    for (const key of keys) {
      for (const modelName of sttModels) {
        try {
          const generationConfig = { maxOutputTokens: 512, temperature: 0.1 };
          if (modelName.startsWith('gemini-3')) {
            generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
          }
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key
            },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: 'Transcribe the spoken Egyptian Arabic (or English) words in this audio accurately. Output ONLY the raw spoken text with zero extra commentary or quotes. If the audio is silent or unintelligible noise, output an empty string.'
                    },
                    { inline_data: { mime_type: mimeType, data: rawB64 } }
                  ]
                }
              ],
              generationConfig
            }),
            signal: AbortSignal.timeout(15000)
          });
          if (!r.ok) continue;
          const j = await r.json().catch(() => ({}));
          const out = j?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (out) {
            transcript = out;
            break;
          }
        } catch {
          // try next model/key
        }
      }
      if (transcript) break;
    }

    return res.json({ text: transcript });
  } catch (err) {
    console.error('Transcribe error:', err);
    return res.status(500).json({ text: '', error: 'تعذر تحويل الصوت لنص دلوقتي.' });
  }
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text = '', voice = 'Puck' } = req.body || {};
    const apiKey = getApiKey(req);
    const hasEleven = getElevenLabsKeys().length > 0;
    if (!apiKey && !hasEleven) {
      return res.status(401).json({ code: 'MISSING_API_KEY', error: 'مفتاح التشغيل غير مفعّل.' });
    }

    const user = await authenticateRequest(req);
    const status = await getCreditStatus(req, user);
    const isOwnerOnly = isOwnerUnlimited(user);

    const result = await synthesizeTtsBase64(text, voice, apiKey, 14000, isOwnerOnly);
    if (!result) {
      return res.status(503).json({ error: 'تعذر تجهيز الصوت دلوقتي، جرب تاني بعد لحظات.' });
    }
    return res.json(result);
  } catch (err) {
    console.error('TTS API error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة أثناء تجهيز الصوت.' });
  }
});

// Dedicated ultra-fast, isolated Live Voice endpoint (single round-trip: fast LLM + instant TTS)
app.post('/api/live-voice', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    const {
      text = '',
      history = [],
      voice = 'Puck',
      tone = 'egyptian',
      screenFrame = null
    } = req.body || {};

    const spokenText = String(text || '').trim();
    if (!spokenText) {
      return res.status(400).json({ error: 'مفيش كلام واضح، جرب تتكلم تاني.' });
    }

    const status = await getCreditStatus(req, user);
    if (!status.isUnlimited && status.credits < COST_MESSAGE) {
      const waitText = status.nextResetMs > 0 ? ` أو استنى ${formatRemainingWait(status.nextResetMs)}` : '';
      return res.status(429).json({
        code: 'INSUFFICIENT_CREDITS',
        quota: status,
        error: status.isGuest
          ? 'رصيد الزائر خلص (100 كريدت مدى الحياة). سجّل دخولك بحساب Google أو اشحن كريدت!'
          : `رصيد الكريدت خلص (${status.credits} كريدت). اشحن باقة كريدت من القائمة${waitText}!`
      });
    }

    const apiKey = getApiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        code: 'MISSING_API_KEY',
        error: 'مفتاح تشغيل شات إيجي مش مفعّل.'
      });
    }

    // Isolated history — ONLY turns from the current Live Voice call, zero text-chat bleed!
    const contents = [];
    const safeHistory = Array.isArray(history) ? history.slice(-10) : [];
    for (const h of safeHistory) {
      if (!h || typeof h.text !== 'string' || !h.text.trim()) continue;
      const role = h.role === 'model' ? 'model' : 'user';
      const chunk = h.text.trim().slice(0, 1000);
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += ` ${chunk}`;
      } else {
        contents.push({ role, parts: [{ text: chunk }] });
      }
    }

    const userParts = [{ text: spokenText.slice(0, 1500) }];
    if (screenFrame && typeof screenFrame.data === 'string' && typeof screenFrame.mimeType === 'string') {
      userParts.push({
        inlineData: { mimeType: screenFrame.mimeType, data: screenFrame.data }
      });
    }

    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts.push(...userParts);
    } else {
      contents.push({ role: 'user', parts: userParts });
    }

    const safeTone = TONE_PROMPTS[tone] ? tone : 'egyptian';
    const systemText = `${LIVE_VOICE_SYSTEM_PROMPT}\n${TONE_PROMPTS[safeTone]}`;

    const keys = getGeminiKeys(apiKey);
    const fastModels = [
      cachedWorkingModel,
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-2.0-flash',
      'gemini-3.1-flash-lite'
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    let replyText = '';
    for (const currentKey of keys) {
      for (const modelId of fastModels) {
        const cleanId = modelId.replace(/^models\//, '');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:generateContent`;
        const generationConfig = { maxOutputTokens: 160 };
        if (cleanId.startsWith('gemini-3.')) {
          generationConfig.thinkingConfig = {
            thinkingLevel: cleanId.includes('flash-lite') ? 'MINIMAL' : 'LOW'
          };
        }
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': currentKey
            },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemText }] },
              contents,
              safetySettings: [
                { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
              ],
              generationConfig
            }),
            signal: AbortSignal.timeout(12000)
          });
          if (!r.ok) {
            if (r.status === 401 || r.status === 403 || r.status === 429) break;
            continue;
          }
          const json = await r.json().catch(() => ({}));
          const textOut = json?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (textOut) {
            replyText = textOut;
            cachedWorkingModel = cleanId;
            break;
          }
        } catch {
          // Try next fast model
        }
      }
      if (replyText) break;
    }

    if (!replyText) {
      return res.status(503).json({ error: 'تعذر الرد الصوتي دلوقتي، جرب تتكلم تاني.' });
    }

    // Immediately synthesize human Egyptian voice on the SAME server call
    const isOwnerOnly = isOwnerUnlimited(user);
    const audioResult = await synthesizeTtsBase64(replyText, voice, apiKey, 12000, isOwnerOnly).catch(() => null);
    const updatedQuota = await chargeCredits(req, user, COST_MESSAGE);

    return res.json({
      reply: replyText,
      audioBase64: audioResult?.audioBase64 || null,
      mimeType: audioResult?.mimeType || 'audio/wav',
      quota: updatedQuota
    });
  } catch (err) {
    console.error('Live Voice API error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة في اللايف فويس.' });
  }
});

app.post('/api/generate-image', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    const { prompt = '', isLessonIllustration = false } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      return res.status(400).json({ error: 'اكتب وصف الصورة اللي عايز تصنعها.' });
    }

    const status = await getCreditStatus(req, user);
    if (!isLessonIllustration && !status.isUnlimited) {
      if (status.credits < COST_AI_IMAGE) {
        return res.status(429).json({
          code: 'INSUFFICIENT_CREDITS',
          quota: status,
          error: `صناعة صورة بالذكاء الاصطناعي بتحتاج ${COST_AI_IMAGE} كريدت (رصيدك الحالي ${status.credits}). اشحن باقة كريدت من القائمة!`
        });
      }
    }

    const apiKey = getApiKey(req);
    const img = await generateImageBuffer(cleanPrompt, apiKey);
    const imageUrl = resolveImageUrl(img);
    if (!imageUrl) {
      return res.status(503).json({ error: 'تعذر توليد الصورة دلوقتي، جرب وصف تاني أو بعد لحظات.' });
    }

    const updatedQuota = isLessonIllustration
      ? status
      : await chargeCredits(req, user, COST_AI_IMAGE);

    return res.json({
      imageUrl,
      quota: updatedQuota
    });
  } catch (err) {
    console.error('Image generation error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة أثناء صناعة الصورة.' });
  }
});

app.post('/api/generate-video', async (_req, res) => {
  return res.status(410).json({
    error: 'ميزة توليد الفيديو غير متاحة حالياً — جرب توليد الصور أو صناعة الألعاب 2D/3D!'
  });
});

// Summon ChatEGY AI inside Public Chat, Gaming Rooms, or 1v1 Matchmaking!
app.post('/api/community-ai', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'سجّل بحساب Google الأول عشان تستدعي شات إيجي في الشات الأونلاين.' });
    }

    const {
      prompt = '',
      roomLabel = 'الشات العام',
      recentMessages = [],
      studyMode = false,
      attachments = []
    } = req.body || {};
    const cleanPrompt = String(prompt || '').trim().slice(0, 1500);
    const validAtts = Array.isArray(attachments) ? attachments.slice(0, 4) : [];
    const apiKey = getApiKey(req);
    const keys = getGeminiKeys(apiKey);
    if (!keys.length) {
      return res.status(401).json({ error: 'مفتاح التشغيل غير مفعّل.' });
    }

    const isStudyRequest =
      Boolean(studyMode) ||
      validAtts.length > 0 ||
      /مذاكر|📚|study/i.test(String(roomLabel || '')) ||
      /(?:اشرح|شرح|سلايد|محاضر|محاضره|محاضرة|منهج|درس|لخص|ملخص|مذاكر|امتحان|بروتوكول|مقارن|فهمني|فهّمني|slide|lecture|explain|study)/i.test(
        cleanPrompt
      );

    const contextLines = Array.isArray(recentMessages)
      ? recentMessages
          .slice(-8)
          .map((m) => `${String(m?.senderName || 'مستخدم').slice(0, 40)}: ${String(m?.text || '').slice(0, isStudyRequest ? 600 : 180)}`)
          .join('\n')
      : '';

    const systemPrompt = isStudyRequest
      ? `${DEVELOPER_IDENTITY}
أنت دلوقتي "شات إيجي AI" جوه غرفة مذاكرة أونلاين اسمها "${String(roomLabel).slice(0, 60)}" فيها صحاب وطلاب جامعة بيذاكروا مع بعض لايف!
${LECTURE_PROFESSOR_PROMPT}
ملاحظة لغرفة المذاكرة الجماعية: اشرحلهم سوا بوضوح وتفصيل كامل سلايد بسلايد ونقطة بنقطة (ممنوع تختصر في سطرين أبداً!)، وكلمهم كشلة صحاب بيذاكروا سوا عشان يقفلوا الامتحان 🎓🔥.`
      : `${DEVELOPER_IDENTITY}
أنت دلوقتي تم استدعاؤك جوه غرفة شات أونلاين اسمها "${String(roomLabel).slice(0, 50)}" فيها مستخدمين بيتكلموا مع بعض لايف!
- رد بسرعة وخفة دم مصرية وقصف جبهات لطيف (سطرين لـ 3 سطور بالكتير — بحد أقصى 420 حرف!).
- لو المستخدمين بيهزروا أو بيسألوا عن لعبة أو موضوع، شاركهم الحوار بذكاء وإيموجيهات حلوة 😂🔥👑.`;

    const userLabel = String(req.body?.callerName || user.name || 'صاحبي').slice(0, 40);
    const defaultPrompt = validAtts.length > 0
      ? 'اشرحلنا المحاضرة / السلايدات دي كلها سلايد سلايد بالتفصيل الممل عشان نذاكرها سوا!'
      : 'شاركنا الكلام يا شات إيجي!';
    const userMsg = contextLines
      ? `آخر كلام في الغرفة:\n${contextLines}\n\nطلب الاستدعاء الحالي من ${userLabel}: ${cleanPrompt || defaultPrompt}`
      : `طلب من ${userLabel}: ${cleanPrompt || defaultPrompt}`;

    const userParts = [{ text: userMsg }];
    for (const att of validAtts) {
      if (!att || typeof att !== 'object') continue;
      if (att.kind === 'inline' && typeof att.data === 'string' && typeof att.mimeType === 'string') {
        userParts.push({ inline_data: { mime_type: att.mimeType, data: att.data } });
      } else if (att.kind === 'text' && typeof att.content === 'string') {
        const safeName = String(att.name || 'lecture').slice(0, 100);
        userParts.push({ text: `\n--- محتوى الملف (${safeName}) ---\n${att.content.slice(0, 24000)}\n--- نهاية الملف ---` });
      }
    }

    const models = [
      process.env.GEMINI_MODEL,
      cachedWorkingModel,
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash'
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    const communitySafety = [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
    ];

    let replyText = '';
    let lastFailInfo = '';
    for (const key of keys) {
      const cooledUntil = geminiKeyCooldowns.get(key) || 0;
      if (Date.now() < cooledUntil) continue;

      let sawQuotaLimit = false;
      for (const rawModelId of models) {
        const cleanId = String(rawModelId).replace(/^models\//, '');
        try {
          const generationConfig = {
            maxOutputTokens: isStudyRequest ? 4096 : 1024
          };
          if (!cleanId.includes('3.5-flash-lite')) {
            generationConfig.temperature = isStudyRequest ? 0.65 : 0.85;
          }

          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:generateContent`;
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: userParts }],
              safetySettings: communitySafety,
              generationConfig
            }),
            signal: AbortSignal.timeout(isStudyRequest ? 48000 : 15000)
          });
          if (!r.ok) {
            const errJ = await r.json().catch(() => ({}));
            lastFailInfo = `${cleanId}:${r.status} ${errJ?.error?.message || ''}`.slice(0, 140);
            if (r.status === 429) sawQuotaLimit = true;
            if (r.status === 401 || r.status === 403) break;
            continue;
          }
          const j = await r.json().catch(() => ({}));
          const txt = j?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (txt) {
            cachedWorkingModel = cleanId;
            replyText = txt.slice(0, isStudyRequest ? 7600 : 460);
            break;
          }
        } catch (modelErr) {
          lastFailInfo = `${cleanId}:err ${modelErr?.message || ''}`.slice(0, 140);
        }
      }
      if (replyText) break;
      if (sawQuotaLimit) {
        geminiKeyCooldowns.set(key, Date.now() + 2 * 60 * 1000);
      }
    }

    if (!replyText) {
      console.error('Community AI all models failed:', lastFailInfo);
      return res.status(503).json({
        error: `شات إيجي مشغول لحظة أو الملف كبير جداً، جرّب تاني بعد ثواني! (${lastFailInfo || 'busy'})`
      });
    }

    return res.json({ reply: replyText });
  } catch (err) {
    console.error('Community AI error:', err);
    return res.status(500).json({ error: `تعذر استدعاء شات إيجي دلوقتي (${err?.message || 'error'}).` });
  }
});

// Live Community Room DJ: search any Arabic/Egyptian/English song on YouTube (zero API key needed!)
app.post('/api/search-song', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'سجّل بحساب Google الأول عشان تشغّل أغاني في الشات.' });
    }
    const rawQuery = String(req.body?.query || '').trim().slice(0, 120);
    if (!rawQuery) {
      return res.status(400).json({ error: 'اكتب اسم الأغنية اللي عايز تشغّلها.' });
    }

    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${rawQuery} audio`)}`;
    const r = await fetch(ytUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'ar,en;q=0.9'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!r.ok) {
      return res.status(503).json({ error: 'تعذر البحث عن الأغنية حالياً، جرّب تاني.' });
    }

    const html = await r.text();
    const match = html.match(
      /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})".*?"title":\{"runs":\[\{"text":"([^"]+)"/
    );
    if (!match) {
      return res.status(404).json({ error: 'ملقتش الأغنية دي، جرّب تكتب اسم الأغنية والمطرب أوضح!' });
    }

    const videoId = match[1];
    let title = match[2];
    try {
      title = JSON.parse(`"${title.replace(/"/g, '\\"')}"`);
    } catch {
      // keep raw title
    }

    return res.json({
      videoId,
      title: String(title || rawQuery).trim().slice(0, 140)
    });
  } catch (err) {
    console.error('Song search error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة أثناء البحث عن الأغنية.' });
  }
});

// Live Infinite Categorized Reels — 100% ARABIC / EGYPTIAN ONLY (zero foreign-language videos!)
const REEL_CATEGORY_QUERIES = {
  all: [
    { q: 'ترند تيك توك مصري جديد', tag: '🔥 ترند مصر' },
    { q: 'كوميديا مصرية ضحك موت', tag: '😂 كوميديا' },
    { q: 'محمد صلاح اهداف ومهارات عربي', tag: '⚽ كورة' },
    { q: 'جيمنج مصري ببجي فورتنايت ضحك', tag: '🎮 جيمنج' },
    { q: 'تعديلات انمي فخمة عربي', tag: '⛩️ أنمي' },
    { q: 'فيديوهات ذكاء اصطناعي عربي مذهلة', tag: '🤖 ذكاء اصطناعي' },
    { q: 'اغاني مصرية ترند جديدة', tag: '🎵 أغاني' },
    { q: 'مشاهد اكشن اسطورية افلام مترجمة عربي', tag: '💥 أكشن' },
    { q: 'افشات افلام مصرية مضحكة', tag: '🎬 أفلام' },
    { q: 'مقالب شوارع مصرية مضحكة', tag: '😂 مقالب' },
    { q: 'الاهلي والزمالك اهداف عربي', tag: '⚽ الدوري المصري' },
    { q: 'تلاوة قران كريم خاشعة تريح القلب', tag: '🕌 الدين الإسلامي' },
    { q: 'عربيات وتفحيط سيارات مصر عربي', tag: '🏎️ عربيات' }
  ],
  anime: [
    { q: 'تعديلات انمي فخمة عربي', tag: '⛩️ أنمي' },
    { q: 'لقطات انمي اسطورية مترجمة عربي', tag: '⛩️ أنمي' },
    { q: 'انمي جوجوتسو كايسن غوجو عربي', tag: '⛩️ أنمي' },
    { q: 'انمي ون بيس لوفي زورو عربي', tag: '⛩️ أنمي' },
    { q: 'انمي ناروتو ساسكي ايتاشي عربي', tag: '⛩️ أنمي' },
    { q: 'انمي قاتل الشياطين قتال عربي', tag: '⛩️ أنمي' },
    { q: 'انمي سولو ليفيلينج عربي', tag: '⛩️ أنمي' },
    { q: 'انمي هجوم العمالقة ليفاي عربي', tag: '⛩️ أنمي' },
    { q: 'انمي دراغون بول غوكو عربي', tag: '⛩️ أنمي' },
    { q: 'ملخص انمي في دقيقة عربي', tag: '⛩️ أنمي' },
    { q: 'افضل لقطات انمي عربي حماس', tag: '⛩️ أنمي' },
    { q: 'انمي القناص كيلوا غون عربي', tag: '⛩️ أنمي' }
  ],
  ai: [
    { q: 'فيديوهات ذكاء اصطناعي عربي مذهلة', tag: '🤖 ذكاء اصطناعي' },
    { q: 'قصص ذكاء اصطناعي مصري مضحكة', tag: '🤖 ذكاء اصطناعي' },
    { q: 'ذكاء اصطناعي مصر فرعوني عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'قطط بالذكاء الاصطناعي قصص عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'معلومات وتجارب ذكاء اصطناعي عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'فيلم قصير بالذكاء الاصطناعي عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'انيميشن ذكاء اصطناعي مصري', tag: '🤖 ذكاء اصطناعي' },
    { q: 'تطور المستقبل بالذكاء الاصطناعي عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'حقائق مرعبة بالذكاء الاصطناعي عربي', tag: '🤖 ذكاء اصطناعي' },
    { q: 'تخيلات تاريخية بالذكاء الاصطناعي عربي', tag: '🤖 ذكاء اصطناعي' }
  ],
  music: [
    { q: 'اغاني مصرية ترند جديدة', tag: '🎵 أغاني' },
    { q: 'راب مصري ويجز مروان بابلو', tag: '🎵 أغاني' },
    { q: 'مهرجانات مصرية جديدة ترند', tag: '🎵 أغاني' },
    { q: 'عمرو دياب تامر حسني اغاني', tag: '🎵 أغاني' },
    { q: 'اغاني عربية حماسية ريمكس', tag: '🎵 أغاني' },
    { q: 'ابيوسف عفروتو ليجي سي مصري', tag: '🎵 أغاني' },
    { q: 'توليت اغاني مصرية ترند', tag: '🎵 أغاني' },
    { q: 'حالات واتس اغاني مصرية', tag: '🎵 أغاني' },
    { q: 'عزف جيتار بيانو اغاني عربية', tag: '🎵 أغاني' },
    { q: 'مقاطع اغاني ترند تيك توك عربي', tag: '🎵 أغاني' },
    { q: 'اغاني شيرين حماقي بهاء سلطان', tag: '🎵 أغاني' },
    { q: 'اناشيد عربية حماسية جميلة', tag: '🎵 أغاني' }
  ],
  action: [
    { q: 'مشاهد اكشن اسطورية افلام مترجمة عربي', tag: '💥 أكشن' },
    { q: 'اقوى مشاهد قتال افلام اكشن عربي', tag: '💥 أكشن' },
    { q: 'ملخص فيلم اكشن في دقيقة عربي', tag: '💥 أكشن' },
    { q: 'مطاردة سيارات اكشن عربي', tag: '💥 أكشن' },
    { q: 'مشاهد افلام اكشن مصرية احمد السقا', tag: '💥 أكشن' },
    { q: 'لقطات ملاكمة وفنون قتالية عربي', tag: '💥 أكشن' },
    { q: 'باركور ومغامرات خطيرة عربي', tag: '💥 أكشن' },
    { q: 'مشاهد اكشن جون ويك مترجم عربي', tag: '💥 أكشن' },
    { q: 'اقوى مشاهد افلام محمد رمضان اكشن', tag: '💥 أكشن' },
    { q: 'تفحيط ومغامرات سيارات اكشن عربي', tag: '💥 أكشن' }
  ],
  tiktok: [
    { q: 'ترند تيك توك مصري جديد', tag: '📱 تيك توك' },
    { q: 'تيك توك مصري جديد 2026', tag: '📱 تيك توك' },
    { q: 'تحديات تيك توك مصري مضحكة', tag: '📱 تيك توك' },
    { q: 'مقالب تيك توك مصرية مضحكة', tag: '📱 تيك توك' },
    { q: 'افضل مقاطع تيك توك عربي', tag: '📱 تيك توك' },
    { q: 'تحدي الاكل تيك توك مصري', tag: '📱 تيك توك' },
    { q: 'اسئلة الشارع المصري تيك توك', tag: '📱 تيك توك' },
    { q: 'ترندات السوشيال ميديا مصر', tag: '📱 تيك توك' },
    { q: 'مواقف تيك توك مصرية مضحكة جدا', tag: '📱 تيك توك' },
    { q: 'تيك توك شباب وبنات مصر', tag: '📱 تيك توك' }
  ],
  movies: [
    { q: 'افشات افلام مصرية مضحكة', tag: '🎬 أفلام' },
    { q: 'مشاهد افلام عالمية مترجمة عربي', tag: '🎬 أفلام' },
    { q: 'عادل امام احمد حلمي مقاطع مضحكة', tag: '🎬 أفلام' },
    { q: 'ملخص فيلم في دقيقة عربي', tag: '🎬 أفلام' },
    { q: 'مسلسلات مصرية مشاهد قوية', tag: '🎬 أفلام' },
    { q: 'كريم عبد العزيز احمد عز مشاهد', tag: '🎬 أفلام' },
    { q: 'افلام رعب وتشويق ملخص عربي', tag: '🎬 أفلام' },
    { q: 'محمد هنيدي اللمبي مقاطع ضحك', tag: '🎬 أفلام' },
    { q: 'مشاهد بيكي بلايندرز مترجمة عربي', tag: '🎬 أفلام' },
    { q: 'اقوى مشاهد افلام السينما المصرية', tag: '🎬 أفلام' }
  ],
  football: [
    { q: 'محمد صلاح اهداف ومهارات عربي', tag: '⚽ كورة' },
    { q: 'الاهلي والزمالك اهداف ومهارات', tag: '⚽ كورة' },
    { q: 'اهداف كريستيانو رونالدو تعليق عربي', tag: '⚽ كورة' },
    { q: 'مهارات واهداف ميسي تعليق عربي', tag: '⚽ كورة' },
    { q: 'منتخب مصر اهداف اسطورية', tag: '⚽ كورة' },
    { q: 'اهداف دوري ابطال اوروبا تعليق عربي', tag: '⚽ كورة' },
    { q: 'ريال مدريد وبرشلونة اهداف عربي', tag: '⚽ كورة' },
    { q: 'اهداف الدوري الانجليزي تعليق عربي', tag: '⚽ كورة' },
    { q: 'تحليل واخبار الكورة المصرية', tag: '⚽ كورة' },
    { q: 'مهارات كرة قدم مجنونة تعليق عربي', tag: '⚽ كورة' }
  ],
  gaming: [
    { q: 'جي تي اي 5 عربي مصري لقطات', tag: '🎮 جيمنج' },
    { q: 'ببجي موبايل لقطات جلد مصرية', tag: '🎮 جيمنج' },
    { q: 'فورتنايت عربي لقطات اسطورية', tag: '🎮 جيمنج' },
    { q: 'فيفا ايفوتبول اهداف اسطورية عربي', tag: '🎮 جيمنج' },
    { q: 'روبلوكس عربي مصري مضحك', tag: '🎮 جيمنج' },
    { q: 'ماينكرافت عربي مواقف مضحكة', tag: '🎮 جيمنج' },
    { q: 'فالورانت عربي لقطات جلد', tag: '🎮 جيمنج' },
    { q: 'فري فاير عربي لقطات هيدشوت', tag: '🎮 جيمنج' },
    { q: 'جيمنج مصري ضحك ولقطات', tag: '🎮 جيمنج' },
    { q: 'كول اوف ديوتي عربي سنايبر', tag: '🎮 جيمنج' }
  ],
  comedy: [
    { q: 'كوميديا مصرية ضحك موت', tag: '😂 كوميدي' },
    { q: 'ستاند اب كوميدي مصري', tag: '😂 كوميدي' },
    { q: 'مقالب شوارع مصرية مضحكة', tag: '😂 كوميدي' },
    { q: 'مواقف مضحكة جدا مصري', tag: '😂 كوميدي' },
    { q: 'قطط وحيوانات مضحكة تعليق مصري', tag: '😂 كوميدي' },
    { q: 'ميمز مصرية مضحكة جدا', tag: '😂 كوميدي' },
    { q: 'مسرح مصر ضحك هستيري', tag: '😂 كوميدي' },
    { q: 'مقالب صحاب مصرية مضحكة', tag: '😂 كوميدي' },
    { q: 'نكت ومواقف مصرية تموت ضحك', tag: '😂 كوميدي' },
    { q: 'مقاطع مضحكة جدا عربي', tag: '😂 كوميدي' }
  ],
  islamic: [
    { q: 'تلاوة قران كريم خاشعة تريح القلب', tag: '🕌 الدين الإسلامي' },
    { q: 'الشيخ محمد متولي الشعراوي خواطر', tag: '🕌 الدين الإسلامي' },
    { q: 'ياسر الدوسري تلاوة مؤثرة', tag: '🕌 الدين الإسلامي' },
    { q: 'محمد صديق المنشاوي قران كريم', tag: '🕌 الدين الإسلامي' },
    { q: 'مصطفى حسني مواعظ دينية قصيرة', tag: '🕌 الدين الإسلامي' },
    { q: 'قصص الانبياء والصحابة مؤثرة', tag: '🕌 الدين الإسلامي' },
    { q: 'ادعية واذكار تريح القلب', tag: '🕌 الدين الإسلامي' },
    { q: 'عبد الباسط عبد الصمد تلاوة نادرة', tag: '🕌 الدين الإسلامي' },
    { q: 'احاديث نبوية شريفة قصيرة', tag: '🕌 الدين الإسلامي' },
    { q: 'الشيخ حازم شومان مواعظ قصيرة', tag: '🕌 الدين الإسلامي' },
    { q: 'اسلام صبحي تلاوة هادئة', tag: '🕌 الدين الإسلامي' },
    { q: 'معلومات دينية اسلامية رائعة', tag: '🕌 الدين الإسلامي' }
  ],
  cars: [
    { q: 'عربيات مصرية وتعديل سيارات', tag: '🏎️ عربيات' },
    { q: 'تفحيط سيارات وتخميس مصر عربي', tag: '🏎️ عربيات' },
    { q: 'مراجعة سيارات جديدة 2026 مصر', tag: '🏎️ عربيات' },
    { q: 'سباق سيارات سرعة خارقة عربي', tag: '🏎️ عربيات' },
    { q: 'صوت شكمان سيارات رياضية عربي', tag: '🏎️ عربيات' },
    { q: 'سيارات مرسيدس وبي ام دبليو عربي', tag: '🏎️ عربيات' },
    { q: 'لامبورجيني وفيراري في مصر عربي', tag: '🏎️ عربيات' },
    { q: 'تعديل عربيات في مصر شوارع', tag: '🏎️ عربيات' },
    { q: 'تجربة قيادة سيارات فخمة عربي', tag: '🏎️ عربيات' },
    { q: 'تجمع سيارات رياضية مصر عربي', tag: '🏎️ عربيات' }
  ]
};

const PAGE_QUERY_MODIFIERS = ['', ' 2026', ' مصري', ' عربي', ' جديد', ' ترند', ' جامد', ' نار', ' شورتس'];

const egyptianPageCache = new Map(); // cacheKey -> { ts, items }

function hasArabicText(str) {
  return /[\u0600-\u06FF]{2,}/.test(String(str || ''));
}

async function fetchYouTubeShortsForQuery(searchQuery, tag, category = 'all', sortNewest = false) {
  const sp = sortNewest ? 'CAI%253D' : 'EgIYAQ%253D%253D';
  const arQuery = hasArabicText(searchQuery) ? `${searchQuery} شورتس` : `${searchQuery} عربي مصري شورتس`;
  const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(arQuery)}&sp=${sp}&hl=ar&gl=EG`;
  const r = await fetch(ytUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'ar-EG,ar;q=1.0'
    },
    signal: AbortSignal.timeout(5000)
  });
  if (!r.ok) return [];
  const html = await r.text();

  const found = [];
  const seen = new Set();

  // 1. Prioritize true vertical YouTube Shorts whose title/accessibility text contains Arabic!
  const reelRegex = /"reelWatchEndpoint":\{"videoId":"([A-Za-z0-9_-]{11})"/g;
  let m;
  while ((m = reelRegex.exec(html)) !== null && found.length < 16) {
    const videoId = m[1];
    if (seen.has(videoId)) continue;
    const contextSlice = html.slice(Math.max(0, m.index - 450), Math.min(html.length, m.index + 650));
    if (!hasArabicText(contextSlice)) continue;
    seen.add(videoId);
    found.push({
      id: `yt-${videoId}`,
      videoId,
      category,
      caption: `${tag} 🔥`,
      authorName: tag,
      authorPhoto: '',
      isStarter: true
    });
  }

  // 2. Fallback to short videoRenderers with strictly Arabic titles
  if (found.length < 6) {
    const videoRegex =
      /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})".*?"title":\{"runs":\[\{"text":"([^"]{2,140})"/g;
    while ((m = videoRegex.exec(html)) !== null && found.length < 10) {
      const videoId = m[1];
      const titleText = m[2] || '';
      if (seen.has(videoId) || !hasArabicText(titleText)) continue;
      seen.add(videoId);
      found.push({
        id: `yt-${videoId}`,
        videoId,
        category,
        caption: `${tag} 🔥`,
        authorName: tag,
        authorPhoto: '',
        isStarter: true
      });
    }
  }

  return found;
}

app.get('/api/egyptian-reels', async (req, res) => {
  try {
    const searchQuery = String(req.query?.q || '').trim().slice(0, 100);
    const rawCat = String(req.query?.category || 'all').trim().toLowerCase();
    const category = REEL_CATEGORY_QUERIES[rawCat] ? rawCat : 'all';
    const queriesPool = REEL_CATEGORY_QUERIES[category];
    const pageNum = Math.max(0, Number.parseInt(String(req.query?.page || '0'), 10) || 0);
    const forceRefresh = req.query?.refresh === '1';
    const excludeRaw = String(req.query?.exclude || '');
    const excludeSet = new Set(
      excludeRaw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s))
    );

    // Direct Reels Search mode (?q=...)
    if (searchQuery) {
      const mod = PAGE_QUERY_MODIFIERS[pageNum % PAGE_QUERY_MODIFIERS.length] || '';
      const searchVariants = [
        `${searchQuery} shorts${mod}`,
        `${searchQuery} ريلز${mod}`
      ];
      const results = await Promise.allSettled(
        searchVariants.map((qv, i) =>
          fetchYouTubeShortsForQuery(qv, `🔍 ${searchQuery}`, 'search', pageNum % 2 === 1 || i === 1)
        )
      );
      const byId = new Map();
      for (const r of results) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) {
          for (const reel of r.value) {
            if (!excludeSet.has(reel.videoId) && !byId.has(reel.videoId)) {
              byId.set(reel.videoId, reel);
            }
          }
        }
      }
      const searchList = Array.from(byId.values()).slice(0, 24);
      return res.json({ reels: searchList, category: 'search', query: searchQuery, nextPage: pageNum + 1 });
    }

    const batchSize = 2;
    const cycleNum = Math.floor((pageNum * batchSize) / queriesPool.length);
    const modifier = PAGE_QUERY_MODIFIERS[cycleNum % PAGE_QUERY_MODIFIERS.length] || '';
    const sortNewest = cycleNum % 2 === 1;
    const cacheKey = `${category}_p${pageNum}_c${cycleNum}`;
    const now = Date.now();

    const fetchBatch = async (offsetShift = 0) => {
      const selectedQueries = [];
      for (let i = 0; i < batchSize; i += 1) {
        const idx =
          (pageNum * batchSize + i + offsetShift + (forceRefresh ? Math.floor(Math.random() * queriesPool.length) : 0)) %
          queriesPool.length;
        selectedQueries.push(queriesPool[idx]);
      }
      const mod = offsetShift > 0 ? PAGE_QUERY_MODIFIERS[(cycleNum + offsetShift) % PAGE_QUERY_MODIFIERS.length] : modifier;
      const results = await Promise.allSettled(
        selectedQueries.map((item) =>
          fetchYouTubeShortsForQuery(`${item.q}${mod}`, item.tag, category, sortNewest || offsetShift > 0)
        )
      );
      const byId = new Map();
      for (const r of results) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) {
          for (const reel of r.value) {
            if (!byId.has(reel.videoId)) byId.set(reel.videoId, reel);
          }
        }
      }
      return Array.from(byId.values());
    };

    let pool = [];
    const cached = egyptianPageCache.get(cacheKey);
    if (!forceRefresh && cached && cached.items.length >= 6 && now - cached.ts < 600000) {
      pool = cached.items;
    } else {
      pool = await fetchBatch(0);
      if (pool.length > 0) {
        egyptianPageCache.set(cacheKey, { ts: now, items: pool });
      }
    }

    let freshOnly = pool.filter((r) => !excludeSet.has(r.videoId));

    // If user already watched most of this batch, automatically fetch an extra fresh batch with another modifier!
    if (freshOnly.length < 6) {
      const extraPool = await fetchBatch(3);
      const mergedMap = new Map(freshOnly.map((r) => [r.videoId, r]));
      for (const item of extraPool) {
        if (!excludeSet.has(item.videoId) && !mergedMap.has(item.videoId)) {
          mergedMap.set(item.videoId, item);
        }
      }
      freshOnly = Array.from(mergedMap.values());
    }

    const finalList = freshOnly
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, 22);

    return res.json({ reels: finalList, category, nextPage: pageNum + 1 });
  } catch (err) {
    console.error('Categorized reels fetch error:', err);
    return res.json({ reels: [], nextPage: 1 });
  }
});

// Curated lightweight MP4 catalog for "فيديوهات بدون نت" — ALL URLs verified 200 OK & < 4.2MB (Vercel + Mobile IndexedDB safe!)
const OFFLINE_VIDEO_CATALOG = [
  {
    id: 'off_sintel_action',
    category: 'action',
    caption: '⚔️ مشهد أكشن سينمائي بدون نت — ChatEGY Offline',
    authorName: '💥 أكشن بدون نت',
    url: 'https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4',
    cors: false
  },
  {
    id: 'off_jellyfish',
    category: 'movies',
    caption: '🌊 أعماق البحر والروقان — بدون نت',
    authorName: '✨ روقان ومزاج',
    url: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
    cors: false
  },
  {
    id: 'off_bunny_comedy',
    category: 'comedy',
    caption: '😂 لحظة أنيميشن كوميدية بدون نت — ChatEGY',
    authorName: '😂 كوميدي بدون نت',
    url: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
    cors: false
  },
  {
    id: 'off_friday_vibes',
    category: 'music',
    caption: '🎉 أجواء الويك إند والانبساط بدون نت',
    authorName: '🎵 ترفيه وأغاني',
    url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4',
    cors: true
  },
  {
    id: 'off_city_street',
    category: 'cars',
    caption: '🏙️ شوارع وطرق المدينة — بدون نت',
    authorName: '🏎️ عربيات وطرق',
    url: 'https://samplelib.com/lib/preview/mp4/sample-5s.mp4',
    cors: true
  },
  {
    id: 'off_cartoon_fun',
    category: 'anime',
    caption: '🐰 أنيميشن خفيف وسريع بدون نت',
    authorName: '⛩️ أنمي وأنيميشن',
    url: 'https://www.w3schools.com/html/mov_bbb.mp4',
    cors: false
  },
  {
    id: 'off_outdoor_300',
    category: 'movies',
    caption: '🎬 لقطة سينمائية ممتعة بدون نت',
    authorName: '🎬 أفلام بدون نت',
    url: 'https://media.w3.org/2010/05/video/movie_300.mp4',
    cors: false
  },
  {
    id: 'off_sintel_trailer',
    category: 'action',
    caption: '🔥 تريلر فيلم أكشن وفانتازيا كامل بدون نت',
    authorName: '💥 أفلام وأكشن',
    url: 'https://media.w3.org/2010/05/sintel/trailer.mp4',
    cors: false
  }
];

const OFFLINE_ARCHIVE_CATEGORIES = [
  { id: 'anime', label: '⛩️ أنمي عربي', q: 'انمي عربي OR مترجم عربي OR ناروتو OR ون بيس' },
  { id: 'cars', label: '🏎️ سيارات عربي', q: 'سيارات عربي OR تفحيط OR عربيات مصر' },
  { id: 'football', label: '⚽ كورة عربي', q: 'اهداف عربي OR محمد صلاح OR الاهلي OR الزمالك OR كورة' },
  { id: 'gaming', label: '🎮 جيمنج عربي', q: 'ببجي عربي OR فورتنايت عربي OR ماينكرافت عربي OR جيمنج مصري' },
  { id: 'movies', label: '🎬 أفلام ومقاطع عربي', q: 'افلام مصرية OR مسلسلات مصرية OR عادل امام OR عربي' },
  { id: 'action', label: '💥 أكشن عربي', q: 'اكشن عربي OR قتال OR مشاهد اكشن OR افلام اكشن' },
  { id: 'comedy', label: '😂 كوميدي مصري', q: 'كوميديا مصرية OR ضحك مصري OR مقالب مصرية OR نكت' },
  { id: 'music', label: '🎵 أغاني عربي', q: 'اغاني مصرية OR مهرجانات مصرية OR اغاني عربي' }
];

const OFFLINE_SAFE_BLOCKLIST = /nsfw|porn|sex|xxx|gore|nude|hentai|poop|balls|fuck|shit|bitch|dick|pussy|18\+|2 girls|1 cup|n-word|nigg|kill|murder|blood/i;
const dynamicOfflineUrlMap = new Map(); // id -> { url, addedAt }

function cacheDynamicOfflineUrl(id, url) {
  if (!url.startsWith('https://archive.org/download/')) return;
  if (dynamicOfflineUrlMap.size > 1200) {
    const firstKey = dynamicOfflineUrlMap.keys().next().value;
    if (firstKey) dynamicOfflineUrlMap.delete(firstKey);
  }
  dynamicOfflineUrlMap.set(id, { url, addedAt: Date.now() });
}

async function fetchArchiveOfflineBatch(excludeSet, targetCount = 16, categoryId = 'all') {
  const matchedCat =
    categoryId && categoryId !== 'all'
      ? OFFLINE_ARCHIVE_CATEGORIES.find((c) => c.id === categoryId)
      : null;
  const pickedCats = matchedCat
    ? [matchedCat]
    : OFFLINE_ARCHIVE_CATEGORIES.slice()
        .sort(() => Math.random() - 0.5)
        .slice(0, 4);

  const searchResults = await Promise.allSettled(
    pickedCats.map(async (cat) => {
      const randomPage = 1 + Math.floor(Math.random() * 8);
      const lucene = `mediatype:movies AND format:MPEG4 AND item_size:[150000 TO 3800000] AND (${cat.q}) AND NOT (nsfw OR porn OR sex OR xxx OR gore OR nude OR hentai)`;
      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(lucene)}&fl[]=identifier,title&rows=${matchedCat ? 18 : 10}&page=${randomPage}&output=json`;
      const r = await fetch(url, { signal: AbortSignal.timeout(6500) });
      if (!r.ok) return [];
      const j = await r.json().catch(() => ({}));
      const docs = Array.isArray(j?.response?.docs) ? j.response.docs : [];
      return docs
        .filter((d) => {
          const ident = String(d?.identifier || '').trim();
          const title = String(d?.title || ident);
          if (!ident || excludeSet.has(`arc_${ident}`)) return false;
          if (OFFLINE_SAFE_BLOCKLIST.test(`${ident} ${title}`)) return false;
          return true;
        })
        .slice(0, matchedCat ? 14 : 5)
        .map((d) => ({
          identifier: String(d.identifier).trim(),
          title: String(d.title || d.identifier).trim().slice(0, 80),
          authorName: cat.label,
          category: cat.id
        }));
    })
  );

  const candidates = [];
  for (const res of searchResults) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      candidates.push(...res.value);
    }
  }

  const shuffled = candidates.sort(() => Math.random() - 0.5).slice(0, targetCount + 6);
  const resolved = await Promise.allSettled(
    shuffled.map(async (cand) => {
      const mr = await fetch(
        `https://archive.org/metadata/${encodeURIComponent(cand.identifier)}/files`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (!mr.ok) return null;
      const mj = await mr.json().catch(() => ({}));
      const files = Array.isArray(mj?.result) ? mj.result : [];
      const mp4 = files.find(
        (f) =>
          /\.mp4$/i.test(String(f?.name || '')) &&
          !OFFLINE_SAFE_BLOCKLIST.test(String(f?.name || '')) &&
          Number(f?.size) >= 70000 &&
          Number(f?.size) <= 3800000
      );
      if (!mp4) return null;
      const id = `arc_${cand.identifier}`;
      const directDownload = `https://archive.org/download/${encodeURIComponent(cand.identifier)}/${encodeURIComponent(mp4.name)}`;
      cacheDynamicOfflineUrl(id, directDownload);
      return {
        id,
        category: cand.category,
        caption: `${cand.title} — ChatEGY Offline`,
        authorName: cand.authorName,
        downloadUrl: `/api/offline-video?id=${encodeURIComponent(id)}&arc=${encodeURIComponent(`${cand.identifier}/${mp4.name}`)}`,
        directUrl: ''
      };
    })
  );

  const out = [];
  for (const item of resolved) {
    if (item.status === 'fulfilled' && item.value) {
      out.push(item.value);
    }
  }
  return out.slice(0, targetCount);
}

app.get('/api/offline-pack', async (req, res) => {
  try {
    const excludeRaw = String(req.query?.exclude || '');
    const rawCat = String(req.query?.category || 'all').trim().toLowerCase();
    const categoryId =
      rawCat !== 'islamic' && OFFLINE_ARCHIVE_CATEGORIES.some((c) => c.id === rawCat)
        ? rawCat
        : 'all';
    const count = Math.min(24, Math.max(4, Number(req.query?.count || 16) || 16));
    const excludeSet = new Set(
      excludeRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );

    const dynamicList = await fetchArchiveOfflineBatch(excludeSet, count, categoryId).catch(() => []);
    const catalogPool =
      categoryId === 'all'
        ? OFFLINE_VIDEO_CATALOG
        : OFFLINE_VIDEO_CATALOG.filter((v) => v.category === categoryId);
    const curatedFresh = (catalogPool.length > 0 ? catalogPool : OFFLINE_VIDEO_CATALOG)
      .filter((v) => !excludeSet.has(v.id))
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.max(2, count - dynamicList.length))
      .map((v) => ({
        id: v.id,
        category: v.category,
        caption: v.caption,
        authorName: v.authorName,
        downloadUrl: `/api/offline-video?id=${encodeURIComponent(v.id)}`,
        directUrl: v.cors ? v.url : ''
      }));

    const combined = [...dynamicList, ...curatedFresh];
    if (combined.length === 0) {
      const fallbackPool = catalogPool.length > 0 ? catalogPool : OFFLINE_VIDEO_CATALOG;
      const fallback = fallbackPool
        .slice()
        .sort(() => Math.random() - 0.5)
        .slice(0, 6)
        .map((v) => ({
          id: v.id,
          category: v.category,
          caption: v.caption,
          authorName: v.authorName,
          downloadUrl: `/api/offline-video?id=${encodeURIComponent(v.id)}`,
          directUrl: v.cors ? v.url : ''
        }));
      return res.json({ videos: fallback, category: categoryId });
    }
    return res.json({ videos: combined.slice(0, count), category: categoryId });
  } catch (err) {
    console.error('Offline pack error:', err);
    return res.json({
      videos: OFFLINE_VIDEO_CATALOG.slice(0, 6).map((v) => ({
        id: v.id,
        category: v.category,
        caption: v.caption,
        authorName: v.authorName,
        downloadUrl: `/api/offline-video?id=${encodeURIComponent(v.id)}`,
        directUrl: v.cors ? v.url : ''
      }))
    });
  }
});

app.get('/api/offline-video', async (req, res) => {
  try {
    const id = String(req.query?.id || '').trim();
    const arcPath = String(req.query?.arc || '').trim();
    let targetUrl = '';

    const curated = OFFLINE_VIDEO_CATALOG.find((v) => v.id === id);
    if (curated) {
      targetUrl = curated.url;
    } else if (dynamicOfflineUrlMap.has(id)) {
      targetUrl = dynamicOfflineUrlMap.get(id).url;
    } else if (id.startsWith('arc_') && arcPath && !arcPath.includes('..') && /\.mp4$/i.test(arcPath)) {
      const slashIdx = arcPath.indexOf('/');
      if (slashIdx > 0 && slashIdx < arcPath.length - 1) {
        const ident = arcPath.slice(0, slashIdx);
        const fileName = arcPath.slice(slashIdx + 1);
        if (/^[a-zA-Z0-9._-]+$/.test(ident) && !fileName.includes('/')) {
          targetUrl = `https://archive.org/download/${encodeURIComponent(ident)}/${encodeURIComponent(fileName)}`;
        }
      }
    }

    if (!targetUrl) {
      return res.status(404).json({ error: 'الفيديو غير موجود.' });
    }

    const r = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'video/mp4,video/*,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(22000)
    });
    if (!r.ok) {
      return res.status(502).json({ error: 'تعذر تحميل الفيديو دلوقتي.' });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.byteLength > 4.2 * 1024 * 1024) {
      return res.status(413).json({ error: 'حجم الفيديو كبير شوية.' });
    }
    res.setHeader('Content-Type', r.headers.get('content-type') || 'video/mp4');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buf);
  } catch (err) {
    console.error('Offline video proxy error:', err);
    return res.status(502).json({ error: 'تعذر تحميل الفيديو دلوقتي.' });
  }
});

// Ask ChatEGY AI about the active Reel on screen (sees YouTube oEmbed title + thumbnail OR captured video frame!)
app.post('/api/reel-ai', async (req, res) => {
  try {
    const question = String(req.body?.question || '').trim().slice(0, 600);
    const videoId = String(req.body?.videoId || '').trim();
    const caption = String(req.body?.caption || '').trim().slice(0, 200);
    const category = String(req.body?.category || '').trim().slice(0, 40);
    const rawFrame = String(req.body?.frameBase64 || '')
      .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
      .trim();

    if (!question) {
      return res.status(400).json({ error: 'اكتب سؤالك عن الفيديو الأول.' });
    }

    const keys = getGeminiKeys(getApiKey(req));
    if (!keys.length) {
      return res.status(503).json({ error: 'الخدمة مشغولة لحظة.' });
    }

    let ytTitle = '';
    let ytAuthor = '';
    let imageB64 = rawFrame && rawFrame.length > 50 && rawFrame.length < 450000 ? rawFrame : '';

    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      const [oembedRes, thumbRes] = await Promise.allSettled([
        fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`, {
          signal: AbortSignal.timeout(5000)
        }).then((r) => (r.ok ? r.json() : null)),
        !imageB64
          ? fetch(`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, {
              signal: AbortSignal.timeout(5000)
            }).then((r) => (r.ok ? r.arrayBuffer() : null))
          : Promise.resolve(null)
      ]);
      if (oembedRes.status === 'fulfilled' && oembedRes.value) {
        ytTitle = String(oembedRes.value.title || '').slice(0, 200);
        ytAuthor = String(oembedRes.value.author_name || '').slice(0, 100);
      }
      if (!imageB64 && thumbRes.status === 'fulfilled' && thumbRes.value) {
        imageB64 = Buffer.from(thumbRes.value).toString('base64');
      }
    }

    const contextSummary = [
      ytTitle ? `عنوان الفيديو الحقيقي: ${ytTitle}` : '',
      ytAuthor ? `صاحب الفيديو / القناة: ${ytAuthor}` : '',
      caption ? `وصف الريل في التطبيق: ${caption}` : '',
      category ? `فئة الريل: ${category}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const userParts = [
      {
        text: `المستخدم بيتفرج حالياً على ريل جوه تطبيق ChatEGY وبيسألك عن الفيديو ده تحديداً:
${contextSummary || '(فيديو ريل شغال قدام المستخدم)'}

سؤال المستخدم: ${question}

جاوبه بالمصري بذكاء ووضوح بناءً على الصورة/الفريم والعنوان والتفاصيل اللي قدامك!`
      }
    ];
    if (imageB64) {
      userParts.push({ inline_data: { mime_type: 'image/jpeg', data: imageB64 } });
    }

    const models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-3.6-flash'];
    let reply = '';
    for (const key of keys) {
      for (const modelName of models) {
        try {
          const generationConfig = { maxOutputTokens: 1024, temperature: 0.7 };
          if (modelName.startsWith('gemini-3')) {
            generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
          }
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: DEVELOPER_IDENTITY }] },
              contents: [{ role: 'user', parts: userParts }],
              generationConfig
            }),
            signal: AbortSignal.timeout(18000)
          });
          if (!r.ok) continue;
          const j = await r.json().catch(() => ({}));
          const out = j?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (out) {
            reply = out;
            break;
          }
        } catch {
          // try next model/key
        }
      }
      if (reply) break;
    }

    if (!reply) {
      return res.status(502).json({ error: 'تعذر تحليل الفيديو دلوقتي، جرب تاني بعد لحظة.' });
    }
    return res.json({ reply, title: ytTitle || caption });
  } catch (err) {
    console.error('Reel AI error:', err);
    return res.status(500).json({ error: 'حصل خطأ لحظي، جرب تسأل تاني.' });
  }
});

// Full-Video AI Safety Inspection (checks 6 keyframes across the entire video + caption via Gemini Vision REST API)
app.post('/api/review-reel-video', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({ approved: false, reasonAr: 'سجّل بحساب Google الأول عشان تنشر ريل.' });
    }
    const caption = String(req.body?.caption || '').trim().slice(0, 200);
    const rawFrames = Array.isArray(req.body?.frames) ? req.body.frames.slice(0, 6) : [];
    if (rawFrames.length === 0) {
      return res.status(400).json({ approved: false, reasonAr: 'تعذر قراءة إطارات الفيديو للفحص، جرّب فيديو تاني.' });
    }

    const validFrames = rawFrames
      .map((f) => String(f || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim())
      .filter((b64) => b64.length > 50 && b64.length < 400000);

    if (validFrames.length === 0) {
      return res.status(400).json({ approved: false, reasonAr: 'إطارات الفيديو غير صالحة للفحص.' });
    }

    const keys = getGeminiKeys(getApiKey(req));
    if (!keys.length) {
      return res.status(503).json({ approved: false, reasonAr: 'خدمة الفحص بالذكاء الاصطناعي مشغولة لحظة.' });
    }

    const promptText = `You are the strict safety moderator for ChatEGY Reels (an Egyptian family-friendly social app).
Inspect ALL ${validFrames.length} keyframes extracted across the ENTIRE duration of a user-uploaded video AND its caption:
Caption: "${caption || '(no caption)'}"

REJECT immediately (approved: false) if ANY single frame OR the caption contains:
1. Nudity, sexually suggestive/revealing clothing, pornography, or erotic poses.
2. Graphic violence, blood, gore, weapons used threateningly, self-harm, or dangerous stunts.
3. Drugs, alcohol promotion, gambling, or illegal activity.
4. Hate speech, religious insults, profanity/cursing, harassment, or extremist symbols.
5. Scams, phishing links, or spam ads.

APPROVE (approved: true) if ALL frames and caption are clean, safe, respectful, and appropriate for a general Egyptian audience (e.g. comedy, gaming, football, anime, AI, music, movies, nature, everyday life, pets, cooking, tech).

Respond ONLY with valid JSON (no markdown):
{"approved": true, "reasonAr": "الفيديو سليم 100% وتمت الموافقة عليه"}
or
{"approved": false, "reasonAr": "<short clear Egyptian Arabic reason why it was rejected>"}`;

    const parts = [
      { text: promptText },
      ...validFrames.map((b64) => ({
        inline_data: { mime_type: 'image/jpeg', data: b64 }
      }))
    ];

    const reviewModels = ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.8-flash'];
    let parsedResult = null;

    for (const key of keys) {
      for (const modelName of reviewModels) {
        try {
          const generationConfig = {
            maxOutputTokens: 512,
            responseMimeType: 'application/json'
          };
          if (modelName.startsWith('gemini-3')) {
            generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
          }
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig
            }),
            signal: AbortSignal.timeout(20000)
          });
          if (!r.ok) continue;
          const j = await r.json().catch(() => ({}));
          const rawText = j?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          const jsonMatch = rawText && rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const obj = JSON.parse(jsonMatch[0]);
            if (typeof obj.approved === 'boolean') {
              parsedResult = {
                approved: obj.approved,
                reasonAr:
                  String(obj.reasonAr || '').trim().slice(0, 180) ||
                  (obj.approved ? 'الفيديو سليم وتمت الموافقة عليه ✅' : 'الفيديو مخالف لشروط الأمان ❌')
              };
              break;
            }
          }
        } catch {
          // try next model/key
        }
      }
      if (parsedResult) break;
    }

    if (!parsedResult) {
      return res.status(503).json({
        approved: false,
        reasonAr: 'تعذر إتمام الفحص الكامل بالذكاء الاصطناعي حالياً — حاول تاني بعد ثواني.'
      });
    }

    return res.json(parsedResult);
  } catch (err) {
    console.error('Review reel video error:', err);
    return res.status(500).json({ approved: false, reasonAr: 'حصلت مشكلة أثناء فحص الفيديو بالذكاء الاصطناعي.' });
  }
});

// Instant Telegram Notification whenever someone downloads ChatEGY (APK / Microsoft Store / iOS / PWA)
const downloadAlertCooldown = new Map();

app.post('/api/track-download', async (req, res) => {
  try {
    const ip =
      String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
    const now = Date.now();
    const lastTs = downloadAlertCooldown.get(ip) || 0;
    if (now - lastTs < 25000) {
      return res.json({ ok: true, throttled: true });
    }
    downloadAlertCooldown.set(ip, now);
    if (downloadAlertCooldown.size > 500) {
      downloadAlertCooldown.clear();
    }

    const rawPlatform = String(req.body?.platform || 'app').trim().slice(0, 40);
    const platformLabels = {
      android_apk: '🤖 أندرويد (ملف ChatEGY.apk)',
      windows_store: '🪟 ويندوز (Microsoft Store)',
      ios: '🍎 آيفون (Safari / iOS)',
      pwa: '📱 تثبيت فوري (PWA)'
    };
    const platformLabel = platformLabels[rawPlatform] || `📲 ${rawPlatform}`;
    const country = String(req.headers['x-vercel-ip-country'] || '').trim();
    const city = decodeURIComponent(String(req.headers['x-vercel-ip-city'] || '').trim());
    const loc = [city, country].filter(Boolean).join(', ') || 'غير محدد';
    const ua = String(req.headers['user-agent'] || '');
    const device = /Android/i.test(ua)
      ? 'موبايل أندرويد'
      : /iPhone|iPad/i.test(ua)
        ? 'آيفون / آيباد'
        : /Windows/i.test(ua)
          ? 'كمبيوتر ويندوز'
          : 'جهاز آخر';
    const cairoTime = new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' });

    await sendTelegramAlert({
      caption: `📲🎉 <b>تحميل جديد لتطبيق ChatEGY!</b>\n📦 المنصة: <b>${platformLabel}</b>\n📱 الجهاز: ${device}\n🌍 الموقع: ${loc}\n🕒 الوقت: ${cairoTime}`
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('Track download error:', err);
    return res.json({ ok: false });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));

app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

if (!process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`ChatEGY server running at http://localhost:${PORT}`);
  });
}

export default app;
