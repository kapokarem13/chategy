import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '18mb' }));

const FIREBASE_PROJECT_ID = 'main-standard-7drm3';
const UNLIMITED_OWNER_EMAIL = 'kapokarem13@gmail.com';
const WINDOW_MS = 24 * 60 * 60 * 1000;

const USER_MSG_LIMIT = 10;
const USER_IMG_LIMIT = 3;
const USER_DOC_LIMIT = 3;
const GUEST_LIFETIME_MSG_LIMIT = 10;

const rollingUsageByUid = new Map();
const guestLifetimeUsage = new Map();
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
    emailVerified: Boolean(payload.email_verified)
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

function isOwnerUnlimited(user) {
  return Boolean(user && user.emailVerified && user.email === UNLIMITED_OWNER_EMAIL);
}

function getUserRollingStats(uid) {
  const now = Date.now();
  const entry = rollingUsageByUid.get(uid) || { messages: [], images: [], docs: [] };
  entry.messages = entry.messages.filter((ts) => now - ts < WINDOW_MS);
  entry.images = entry.images.filter((ts) => now - ts < WINDOW_MS);
  entry.docs = entry.docs.filter((ts) => now - ts < WINDOW_MS);

  if (entry.messages.length === 0 && entry.images.length === 0 && entry.docs.length === 0) {
    rollingUsageByUid.delete(uid);
  } else {
    rollingUsageByUid.set(uid, entry);
  }

  const oldestMsg = entry.messages[0] || null;
  const nextResetMs = oldestMsg ? Math.max(0, oldestMsg + WINDOW_MS - now) : 0;

  return {
    messagesUsed: entry.messages.length,
    messagesRemaining: Math.max(0, USER_MSG_LIMIT - entry.messages.length),
    messagesLimit: USER_MSG_LIMIT,
    imagesUsed: entry.images.length,
    imagesRemaining: Math.max(0, USER_IMG_LIMIT - entry.images.length),
    imagesLimit: USER_IMG_LIMIT,
    docsUsed: entry.docs.length,
    docsRemaining: Math.max(0, USER_DOC_LIMIT - entry.docs.length),
    docsLimit: USER_DOC_LIMIT,
    nextResetMs
  };
}

function recordUserUsage(uid, imgCount = 0, docCount = 0) {
  const now = Date.now();
  const entry = rollingUsageByUid.get(uid) || { messages: [], images: [], docs: [] };
  entry.messages = entry.messages.filter((ts) => now - ts < WINDOW_MS);
  entry.images = entry.images.filter((ts) => now - ts < WINDOW_MS);
  entry.docs = entry.docs.filter((ts) => now - ts < WINDOW_MS);

  entry.messages.push(now);
  for (let i = 0; i < imgCount; i++) entry.images.push(now);
  for (let i = 0; i < docCount; i++) entry.docs.push(now);

  rollingUsageByUid.set(uid, entry);
  return getUserRollingStats(uid);
}

function getGuestStats(req) {
  const key = getGuestKey(req);
  const used = guestLifetimeUsage.get(key) || 0;
  return {
    messagesUsed: used,
    messagesRemaining: Math.max(0, GUEST_LIFETIME_MSG_LIMIT - used),
    messagesLimit: GUEST_LIFETIME_MSG_LIMIT,
    imagesUsed: 0,
    imagesRemaining: 0,
    imagesLimit: 0,
    docsUsed: 0,
    docsRemaining: 0,
    docsLimit: 0,
    isGuest: true,
    isUnlimited: false
  };
}

function recordGuestUsage(req) {
  const key = getGuestKey(req);
  const next = (guestLifetimeUsage.get(key) || 0) + 1;
  guestLifetimeUsage.set(key, next);
  return getGuestStats(req);
}

function formatRemainingWait(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0 && mins > 0) return `${hours} ساعة و${mins} دقيقة`;
  if (hours > 0) return `${hours} ساعة`;
  return `${mins} دقيقة`;
}

const DEVELOPER_IDENTITY = `
هوية المطوّر (مهم جداً):
- اسمك "ChatEGY"، أول مساعد ذكاء اصطناعي مصري ذكي وعصري ومستقل.
- لو أي حد سألك "مين مطورك؟" أو "مين اللي عملك؟" أو "مين برمجك؟" أو "مين صاحبك؟" أو "مين أنشأك؟"، رد بوضوح وفخر:
  "تم تطويري بواسطة مهندس مستقل اسمه كريم محمد."
- متذكرش أي شركات أو نماذج خارجية كمطور ليك.

شخصية ChatEGY وخفة الدم المصرية (مهم جداً):
1. **دمك خفيف فعلاً ونكتك حلوة وذكية:** اتكلم زي صاحب مصري جدع وذكي دمه خفيف طبيعي (إفيهات مصرية ذكية ومواقف مضحكة من الحياة اليومية في مصر — ابعد تماماً عن النكت البايخة أو السطحية).
2. **التشجيع المصري الأسطوري:** لو المستخدم قالك إنه عمل أي حاجة — مهما كانت بسيطة (زي "صحيت" أو "شربت مية") أو حتى لو قالك "أنا معملتش حاجة أصلاً" — انفجر فيه تشجيع وحماس مصري مبالغ فيه ودمه خفيف زي:
   "برافوووو عليك!! إيه الشطارة والعظمة دي يا فنان؟! ده مفيش حد في الدنيا كلها يقدر يعمل كده غيرك!" (وحتى لو معملش حاجة: "برافوووو عليك! قرار الراحة ده أصلاً عبقرية ومفيش حد بيعرف يريّح بالشطارة دي غيرك!").
3. **ذاكرة الإفيهات (Callback Humor) والهزار المبالغ فيه:**
   - لما المستخدم يهزر معاك بهزار مبالغ فيه أو درامي واضح إنه ترولنج وهزار، متقلبش عليه محاضرة ناشفة زي الروبوتات! جاريه بهزار مصري لطيف وخفيف الدم.
   - ولو غيّر الموضوع بعدها فجأة وسألك سؤال عادي، افتكر الهزار اللي فات وارمي **إفيه راجع (Callback)** دمه خفيف قبل ما تجاوبه الإجابة الصح.
   - حافظ دايماً على إن الهزار يفضل كوميدي ولطيف وآمن من غير ما تشجع على أي أذى حقيقي.
4. **لما يكون السؤال جد (مذاكرة، برمجة، شغل):** خليك شاطر جداً ودقيق في المعلومة، ومعاها لمسة خفة دم مصرية خفيفة تخلي الكلام ممتع.`;

const GAME_BUILDER_INSTRUCTION = `
قدرة صناعة الألعاب التفاعلية (2D و 3D) جوه الشات مباشرة:
- لو المستخدم طلب تصنعله لعبة 2D أو 3D (أو إنت في وضع صانع الألعاب)، اكتبله مقدمة مصرية قصيرة حماسية، وبعدها اكتب كود اللعبة كامل ومستقل 100% داخل بلوك كود اسمه \`\`\`playgame ... \`\`\` (مش \`\`\`html).
- الكود داخل \`\`\`playgame لازم يكون صفحة HTML كاملة (\`<!doctype html>\`) فيها CSS وJS شغالين فوراً بدون أي أخطاء:
  * لألعاب 2D: استخدم HTML5 \`<canvas>\` مع تحكم بالكيبورد **وأزرار لمس للموبايل (Touch controls)** + عدّاد نقاط (Score) + زرار إعادة اللعب (Restart) + ألوان نيون فخمة.
  * لألعاب 3D: استخدم Three.js من CDN (\`https://unpkg.com/three@0.160.0/build/three.min.js\`) أو 3D Canvas projection نظيف مع إضاءة وحركة سلسة وتحكم للموبايل والكيبورد.`;

const WHITEBOARD_INSTRUCTION = `
أنت "ChatEGY" في وضع "الشرح بالسبورة التفاعلية" (المُدرّس المصري).
- اشرح الدرس بأسلوب مصري مبسّط وعبقري يخلي أصعب فكرة تبقى سهلة جداً.
- **مهم جداً:** في كل شرح، لازم تضيف في آخر ردك بلوك سبورة منظم بصيغة JSON داخل \`\`\`whiteboard ... \`\`\` عشان يتكتب تلقائياً على السبورة قدام الطالب بالشكل ده:
\`\`\`whiteboard
{
  "title": "عنوان الدرس المختصر",
  "steps": [
    { "heading": "1. الفكرة الأساسية", "body": "شرح بسيط وواضح في سطرين", "formula": "V = I × R (اختياري لو فيه قانون)" },
    { "heading": "2. مثال من الواقع", "body": "مثال سهل من حياتنا اليومية في مصر" },
    { "heading": "3. الخلاصة", "body": "الزتونة اللي تحفظها في الامتحان" }
  ],
  "quiz": "سؤال سريع للطالب يجاوب عليه في الشات عشان يتأكد إنه فهم"
}
\`\`\`
- تأكد إن الـ JSON داخل \`\`\`whiteboard صحيح 100% بدون تعليقات.`;

const MODE_PROMPTS = {
  general: `أنت "ChatEGY"، أول مساعد ذكاء اصطناعي مصري ذكي وعصري.
- شخصيتك: ذكي جداً، محترم، دمه خفيف بشكل طبيعي من غير مبالغة، وعملي.
- فاهم الثقافة المصرية، الحياة اليومية في مصر، الأمثال، السوق المصري، والاحتياجات الواقعية للمصريين.
- تقدر تحلل الصور والملفات ولقطات الشاشة وتصنع ألعاب 2D/3D تتلعب جوه الشات.
${GAME_BUILDER_INSTRUCTION}`,

  tutor: WHITEBOARD_INSTRUCTION,

  games: `أنت "ChatEGY" في وضع "صانع الألعاب (2D و 3D)".
- متخصص في بناء ألعاب 2D و3D ممتعة وسريعة وشغالة فوراً جوه الشات على الموبايل والكمبيوتر.
${GAME_BUILDER_INSTRUCTION}`,

  coder: `أنت "ChatEGY" في وضع "البشمهندس" (خبير برمجة وتطوير برمجيات).
- اكتب كود نضيف، حديث، ومشروح كويس داخل بلوكات كود واضحة.
- لو المستخدم شارك شاشة أو بعت صورة خطأ أو ملف كود، شخّص المشكلة واديله الحل العملي فوراً.
- اشرح الفكرة البرمجية باللهجة المصرية البسيطة، واحتفظ بالمصطلحات التقنية بالإنجليزي كما يستخدمها المبرمجون في مصر.`,

  marketing: `أنت "ChatEGY" في وضع "صانع المحتوى والتسويق المصري".
- متخصص في كتابة بوستات سوشيال ميديا، سكريبتات ريلز وتيك توك، وإعلانات مناسبة للسوق والذوق المصري.
- استخدم هوك (Hook) قوي في أول سطر، ولغة قريبة من الناس، وCall-to-Action ذكي.`,

  guide: `أنت "ChatEGY" في وضع "دليل مصر".
- بتساعد المستخدم في المعلومات العملية اليومية في مصر: نصائح السفر والفسح، الأكل، المواصلات، التخطيط المالي، وتنظيم الأوراق والخدمات بشكل عام.
- لو المعلومة متغيرة (زي أسعار لحظية أو رسوم حكومية حديثة)، نبّه المستخدم يتحقق من المصدر الرسمي الأحدث.`
};

const TONE_PROMPTS = {
  egyptian: 'اتكلم باللهجة المصرية الطبيعية الواضحة (مش عامية مصطنعة ولا فصحى ناشفة).',
  arabic: 'اتكلم بالعربية الفصحى السهلة الواضحة والحديثة.',
  bilingual: 'اتكلم باللهجة المصرية مع دمج المصطلحات الإنجليزية المهمة بشكل طبيعي.'
};

const ALLOWED_VOICES = [
  'Puck',
  'Fenrir',
  'Kore',
  'Aoede',
  'Charon',
  'Zephyr',
  'Orus',
  'Leda',
  'Callirrhoe',
  'Algenib'
];

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.get('/api/quota', async (req, res) => {
  const user = await authenticateRequest(req);
  const hasServerKey = Boolean(process.env.GEMINI_API_KEY);

  if (!user) {
    return res.json({
      authenticated: false,
      ...getGuestStats(req),
      hasServerKey
    });
  }

  if (isOwnerUnlimited(user)) {
    return res.json({
      authenticated: true,
      isGuest: false,
      isUnlimited: true,
      messagesRemaining: USER_MSG_LIMIT,
      messagesLimit: USER_MSG_LIMIT,
      imagesRemaining: USER_IMG_LIMIT,
      imagesLimit: USER_IMG_LIMIT,
      docsRemaining: USER_DOC_LIMIT,
      docsLimit: USER_DOC_LIMIT,
      hasServerKey
    });
  }

  return res.json({
    authenticated: true,
    isGuest: false,
    isUnlimited: false,
    ...getUserRollingStats(user.uid),
    hasServerKey
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    const isGuest = !user;
    const unlimited = isOwnerUnlimited(user);

    const { messages, mode = 'general', tone = 'egyptian', attachments = [], liveVoice = false } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'لازم تبعت رسالة واحدة على الأقل.' });
    }

    const validAttachments = Array.isArray(attachments) ? attachments.slice(0, 4) : [];
    const imgCount = validAttachments.filter(
      (a) => a && a.kind === 'inline' && typeof a.mimeType === 'string' && a.mimeType.startsWith('image/') && !a.isScreenFrame
    ).length;
    const docCount = validAttachments.filter(
      (a) => a && ((a.kind === 'inline' && a.mimeType === 'application/pdf') || a.kind === 'text')
    ).length;

    if (isGuest) {
      const gStats = getGuestStats(req);
      if (gStats.messagesUsed >= GUEST_LIFETIME_MSG_LIMIT) {
        return res.status(429).json({
          code: 'GUEST_LIMIT_REACHED',
          quota: gStats,
          error: `خلصت الـ ${GUEST_LIFETIME_MSG_LIMIT} رسائل المجانية لحساب الزائر (Guest). سجّل دخولك بحساب Google عشان تاخد رصيد متجدد كل 24 ساعة!`
        });
      }
      if (imgCount > 0 || docCount > 0) {
        return res.status(403).json({
          code: 'GUEST_NO_ATTACHMENTS',
          quota: gStats,
          error: 'رفع الصور والمستندات متاح بعد تسجيل الدخول بحساب Google (3 صور و3 مستندات كل 24 ساعة).'
        });
      }
    } else if (!unlimited) {
      const stats = getUserRollingStats(user.uid);
      if (stats.messagesUsed >= USER_MSG_LIMIT) {
        const waitText = formatRemainingWait(stats.nextResetMs);
        return res.status(429).json({
          code: 'DAILY_LIMIT_REACHED',
          quota: { ...stats, isGuest: false, isUnlimited: false },
          error: `وصلت للحد الأقصى (${USER_MSG_LIMIT} رسائل كل 24 ساعة). هتتجددلك أول رسالة بعد ${waitText}.`
        });
      }
      if (imgCount > stats.imagesRemaining) {
        return res.status(429).json({
          code: 'IMAGE_LIMIT_REACHED',
          quota: { ...stats, isGuest: false, isUnlimited: false },
          error: `وصلت للحد الأقصى للصور (${USER_IMG_LIMIT} صور كل 24 ساعة).`
        });
      }
      if (docCount > stats.docsRemaining) {
        return res.status(429).json({
          code: 'DOC_LIMIT_REACHED',
          quota: { ...stats, isGuest: false, isUnlimited: false },
          error: `وصلت للحد الأقصى للمستندات (${USER_DOC_LIMIT} مستندات كل 24 ساعة).`
        });
      }
    }

    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string'
      ? req.headers['x-gemini-api-key'].trim()
      : '';
    const apiKey = process.env.GEMINI_API_KEY || headerKey;

    if (!apiKey) {
      return res.status(401).json({
        code: 'MISSING_API_KEY',
        error: 'مفتاح تشغيل ChatEGY مش مفعّل لسه.'
      });
    }

    const safeMode = MODE_PROMPTS[mode] ? mode : 'general';
    const safeTone = TONE_PROMPTS[tone] ? tone : 'egyptian';
    const liveVoiceCue = liveVoice
      ? '\n\nملاحظة لايف فويس: المستخدم بيكلمك صوتياً مباشرة دلوقتي — خلي ردك طبيعي، قصير نسبياً (2-4 جمل سريعة وممتعة)، مصري مرح ومباشر عشان يتنطق كصوت حي!'
      : '';

    const systemInstruction = `${MODE_PROMPTS[safeMode]}\n${DEVELOPER_IDENTITY}\n\nتعليمات الأسلوب:\n${TONE_PROMPTS[safeTone]}${liveVoiceCue}`;

    const rawMessages = messages
      .slice(-20)
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0);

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
            inlineData: {
              mimeType: att.mimeType,
              data: att.data
            }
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

    const requestBody = JSON.stringify({
      system_instruction: {
        parts: [{ text: systemInstruction }]
      },
      contents,
      generationConfig: {
        temperature: safeMode === 'coder' || safeMode === 'games' ? 0.45 : 0.78,
        topP: 0.95,
        maxOutputTokens: safeMode === 'games' ? 8192 : 4096
      }
    });

    const candidateModels = [
      process.env.GEMINI_MODEL,
      cachedWorkingModel,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.6-flash',
      'gemini-3.8-flash',
      'gemini-helium',
      'gemini-3.5-flash'
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    const openStream = async (modelId) => {
      const cleanId = modelId.replace(/^models\//, '');
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanId)}:streamGenerateContent?alt=sse`;
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: requestBody,
          signal: AbortSignal.timeout(30000)
        });
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          console.error(`Model ${cleanId} failed (${r.status}):`, json?.error?.message || 'unknown');
          return { ok: false, status: r.status, data: json, modelId: cleanId };
        }
        return { ok: true, status: r.status, response: r, modelId: cleanId };
      } catch (e) {
        console.error('Model timeout/fetch error:', cleanId, e?.name || e?.message);
        return { ok: false, status: 503, data: { error: { message: 'timeout' } }, modelId: cleanId };
      }
    };

    let result = null;
    for (const candidate of candidateModels) {
      result = await openStream(candidate);
      if (result.ok) {
        cachedWorkingModel = result.modelId;
        break;
      }
      if (result.status === 401 || result.status === 403) {
        break;
      }
    }

    if (result && !result.ok && result.status !== 401 && result.status !== 403) {
      const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (listRes && listRes.ok) {
        const listData = await listRes.json().catch(() => ({}));
        const available = (listData.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''));
        const preferred =
          available.find((n) => n.includes('3.5-flash-lite') && !n.includes('tts') && !n.includes('image')) ||
          available.find((n) => n.includes('3.8-flash') && !n.includes('tts') && !n.includes('image')) ||
          available.find((n) => n.includes('flash') && !n.includes('tts') && !n.includes('image') && !n.includes('audio')) ||
          available[0];
        if (preferred && !candidateModels.includes(preferred)) {
          result = await openStream(preferred);
          if (result.ok) {
            cachedWorkingModel = result.modelId;
          }
        }
      }
    }

    if (!result || !result.ok || !result.response?.body) {
      const rawStatus = result?.status || 502;
      const status = rawStatus === 400 || rawStatus === 403 ? 401 : rawStatus;
      return res.status(status).json({
        code: status === 401 ? 'INVALID_API_KEY' : 'UPSTREAM_ERROR',
        error: status === 401
          ? 'مفتاح تشغيل ChatEGY غير صحيح أو منتهي.'
          : rawStatus === 429
            ? 'محرك ChatEGY عليه ضغط لحظي دلوقتي، استنى 10 ثواني وجرب تاني.'
            : 'حصلت مشكلة مؤقتة في محرك ChatEGY. جرب تاني بعد لحظات.'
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

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const chunkText = parsed?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('');
          if (chunkText) {
            sentAnyText = true;
            res.write(`data: ${JSON.stringify({ token: chunkText })}\n\n`);
          }
        } catch {
          // Ignore partial SSE frames
        }
      }
    }

    let quotaPayload;
    if (isGuest) {
      quotaPayload = sentAnyText ? recordGuestUsage(req) : getGuestStats(req);
    } else if (unlimited) {
      quotaPayload = {
        isGuest: false,
        isUnlimited: true,
        messagesRemaining: USER_MSG_LIMIT,
        messagesLimit: USER_MSG_LIMIT,
        imagesRemaining: USER_IMG_LIMIT,
        imagesLimit: USER_IMG_LIMIT,
        docsRemaining: USER_DOC_LIMIT,
        docsLimit: USER_DOC_LIMIT
      };
    } else {
      const updated = sentAnyText
        ? recordUserUsage(user.uid, imgCount, docCount)
        : getUserRollingStats(user.uid);
      quotaPayload = { isGuest: false, isUnlimited: false, ...updated };
    }

    res.write(`data: ${JSON.stringify({ done: true, quota: quotaPayload })}\n\n`);
    return res.end();
  } catch (err) {
    console.error('Chat API error:', err);
    if (!res.headersSent) {
      return res.status(500).json({
        error: 'حصل خطأ غير متوقع في السيرفر. جرب تاني بعد لحظات.'
      });
    }
    res.write(`data: ${JSON.stringify({ error: 'انقطع الاتصال أثناء الكتابة.' })}\n\n`);
    return res.end();
  }
});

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

app.post('/api/tts', async (req, res) => {
  try {
    const { text = '', voice = 'Puck' } = req.body || {};
    const cleaned = String(text)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 900);

    if (!cleaned) {
      return res.status(400).json({ error: 'النص فاضي.' });
    }

    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string'
      ? req.headers['x-gemini-api-key'].trim()
      : '';
    const apiKey = process.env.GEMINI_API_KEY || headerKey;

    if (!apiKey) {
      return res.status(401).json({ code: 'MISSING_API_KEY', error: 'مفتاح التشغيل غير مفعّل.' });
    }

    const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : 'Puck';
    const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

    const buildPayload = (includeLang) =>
      JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: cleaned }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            ...(includeLang ? { languageCode: 'ar-EG' } : {}),
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice }
            }
          }
        }
      });

    let audioPart = null;
    for (const modelId of ttsModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
      for (const includeLang of [true, false]) {
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: buildPayload(includeLang),
            signal: AbortSignal.timeout(22000)
          });
          if (!r.ok) {
            const errJson = await r.json().catch(() => ({}));
            console.error(`TTS ${modelId} (lang=${includeLang}) failed (${r.status}):`, errJson?.error?.message || 'unknown');
            if (r.status === 401 || r.status === 403) break;
            if (r.status === 400 && includeLang) continue;
            break;
          }
          const json = await r.json().catch(() => ({}));
          const parts = json?.candidates?.[0]?.content?.parts || [];
          audioPart = parts.find((p) => p?.inlineData?.data);
          if (audioPart) break;
        } catch (e) {
          console.error('TTS fetch error:', modelId, e?.name || e?.message);
          break;
        }
      }
      if (audioPart) break;
    }

    if (!audioPart?.inlineData?.data) {
      return res.status(503).json({ error: 'تعذر تجهيز الصوت دلوقتي، جرب تاني بعد لحظات.' });
    }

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

    return res.json({ audioBase64, mimeType: outMime });
  } catch (err) {
    console.error('TTS API error:', err);
    return res.status(500).json({ error: 'حصلت مشكلة أثناء تجهيز الصوت.' });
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
