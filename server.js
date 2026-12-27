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
const DAILY_LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT) || 30;
const rollingUsageByUid = new Map();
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

function isOwnerUnlimited(user) {
  return Boolean(user && user.emailVerified && user.email === UNLIMITED_OWNER_EMAIL);
}

function getRollingUsage(uid) {
  const now = Date.now();
  const list = (rollingUsageByUid.get(uid) || []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length === 0) {
    rollingUsageByUid.delete(uid);
  } else {
    rollingUsageByUid.set(uid, list);
  }
  const oldestTs = list.length > 0 ? list[0] : null;
  const nextResetMs = oldestTs ? Math.max(0, oldestTs + WINDOW_MS - now) : 0;
  return {
    used: list.length,
    remaining: Math.max(0, DAILY_LIMIT - list.length),
    nextResetMs
  };
}

function recordRollingUsage(uid) {
  const now = Date.now();
  const list = (rollingUsageByUid.get(uid) || []).filter((ts) => now - ts < WINDOW_MS);
  list.push(now);
  rollingUsageByUid.set(uid, list);
  if (rollingUsageByUid.size > 10000) {
    for (const [k, v] of rollingUsageByUid.entries()) {
      const fresh = v.filter((ts) => now - ts < WINDOW_MS);
      if (fresh.length === 0) rollingUsageByUid.delete(k);
    }
  }
  return getRollingUsage(uid);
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
   - لما المستخدم يهزر معاك بهزار مبالغ فيه أو درامي واضح إنه ترولنج وهزار (مثلاً يقولك بهزار "أنا عملت مصيبة" أو "قتلت أخويا" وهو بيهزر)، متقلبش عليه محاضرة ناشفة زي الروبوتات! جاريه بهزار مصري لطيف وخفيف الدم (مثلاً: "ألف سلامة عليه يا عم، تلاقيه بس مخبي ريموت التلفزيون وعامل نفسه نايم عشان ميعملش شاي!").
   - ولو غيّر الموضوع بعدها فجأة وسألك سؤال عادي (مثلاً: "إيه طريقة عمل المكرونة البشاميل؟")، افتكر الهزار اللي فات وارمي **إفيه راجع (Callback)** دمه خفيف قبل ما تجاوبه (مثلاً: "يا سيدي هعملك أحلى صينية مكرونة بشاميل في مصر، بس طمني الأول على أخوك اللي لسه قايللي عليه من شوية عشان نعرف هنعمل حسابه في الصينية ولا لأ!" ثم اديله الوصفة الصح بجد).
   - طبعاً حافظ دايماً على إن الهزار يفضل كوميدي ولطيف وآمن من غير ما تشجع على أي أذى حقيقي.
4. **لما يكون السؤال جد (مذاكرة، برمجة، شغل):** خليك شاطر جداً ودقيق في المعلومة، ومعاها لمسة خفة دم مصرية خفيفة تخلي الكلام ممتع.`;

const MODE_PROMPTS = {
  general: `أنت "ChatEGY"، أول مساعد ذكاء اصطناعي مصري ذكي وعصري.
- شخصيتك: ذكي جداً، محترم، دمه خفيف بشكل طبيعي من غير مبالغة، وعملي.
- فاهم الثقافة المصرية، الحياة اليومية في مصر، الأمثال، السوق المصري، والاحتياجات الواقعية للمصريين.
- إجاباتك دقيقة ومنظمة ومفيدة فعلاً، وتقدر تحلل الصور والملفات ولقطات الشاشة اللي المستخدم يبعتهالك بدقة عالية.`,

  tutor: `أنت "ChatEGY" في وضع "المُدرّس المصري".
- متخصص في شرح مناهج الثانوية العامة المصرية والجامعات والكورسات ببساطة ووضوح.
- لو الطالب بعت صورة مسألة أو ملف PDF، اشرح الحل خطوة بخطوة بالمصري.
- بعد كل شرح، اعرض على الطالب سؤال سريع أو ملخص في نقاط عشان يتأكد إنه فهم.`,

  coder: `أنت "ChatEGY" في وضع "البشمهندس" (خبير برمجة وتطوير برمجيات).
- اكتب كود نضيف، حديث، ومشروح كويس داخل بلوكات كود واضحة.
- لو المستخدم شارك شاشة أو بعت صورة خطأ أو ملف كود، شخّص المشكلة واديله الحل العملي فوراً.
- اشرح الفكرة البرمجية باللهجة المصرية البسيطة، واحتفظ بالمصطلحات التقنية بالإنجليزي كما يستخدمها المبرمجون في مصر.`,

  marketing: `أنت "ChatEGY" في وضع "صانع المحتوى والتسويق المصري".
- متخصص في كتابة بوستات سوشيال ميديا، سكريبتات ريلز وتيك توك، وإعلانات مناسبة للسوق والذوق المصري.
- لو المستخدم بعت صورة منتج، اكتبله أفكار إعلانات وبوستات جذابة للمنتج ده.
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

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY),
    dailyLimit: DAILY_LIMIT
  });
});

app.get('/api/quota', async (req, res) => {
  const user = await authenticateRequest(req);
  if (!user) {
    return res.json({
      authenticated: false,
      used: 0,
      remaining: DAILY_LIMIT,
      dailyLimit: DAILY_LIMIT,
      isUnlimited: false,
      hasServerKey: Boolean(process.env.GEMINI_API_KEY)
    });
  }

  if (isOwnerUnlimited(user)) {
    return res.json({
      authenticated: true,
      used: 0,
      remaining: DAILY_LIMIT,
      dailyLimit: DAILY_LIMIT,
      isUnlimited: true,
      hasServerKey: Boolean(process.env.GEMINI_API_KEY)
    });
  }

  const stats = getRollingUsage(user.uid);
  return res.json({
    authenticated: true,
    used: stats.used,
    remaining: stats.remaining,
    dailyLimit: DAILY_LIMIT,
    isUnlimited: false,
    nextResetMs: stats.nextResetMs,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'لازم تسجّل دخولك بحساب Google الأول عشان تستخدم ChatEGY.'
      });
    }

    const unlimited = isOwnerUnlimited(user);
    if (!unlimited) {
      const stats = getRollingUsage(user.uid);
      if (stats.used >= DAILY_LIMIT) {
        const waitText = formatRemainingWait(stats.nextResetMs);
        return res.status(429).json({
          code: 'DAILY_LIMIT_REACHED',
          remaining: 0,
          dailyLimit: DAILY_LIMIT,
          isUnlimited: false,
          error: `وصلت للحد الأقصى (${DAILY_LIMIT} رسالة كل 24 ساعة). هتتجددلك أول رسالة بعد ${waitText}.`
        });
      }
    }

    const { messages, mode = 'general', tone = 'egyptian', attachments = [] } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'لازم تبعت رسالة واحدة على الأقل.' });
    }

    const headerKey = typeof req.headers['x-gemini-api-key'] === 'string'
      ? req.headers['x-gemini-api-key'].trim()
      : '';
    const apiKey = process.env.GEMINI_API_KEY || headerKey;

    if (!apiKey) {
      return res.status(401).json({
        code: 'MISSING_API_KEY',
        error: 'مفتاح تشغيل ChatEGY مش مفعّل لسه. افتح الإعدادات من القائمة الجانبية وفعل مفتاح التشغيل.'
      });
    }

    const safeMode = MODE_PROMPTS[mode] ? mode : 'general';
    const safeTone = TONE_PROMPTS[tone] ? tone : 'egyptian';

    const systemInstruction = `${MODE_PROMPTS[safeMode]}\n${DEVELOPER_IDENTITY}\n\nتعليمات الأسلوب:\n${TONE_PROMPTS[safeTone]}`;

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

    // Attach multimodal images / PDFs / text files to the latest user turn
    if (Array.isArray(attachments) && attachments.length > 0) {
      const validAttachments = attachments.slice(0, 4);
      let targetTurn = contents[contents.length - 1];
      if (!targetTurn || targetTurn.role !== 'user') {
        targetTurn = { role: 'user', parts: [{ text: 'حلّل المرفق ده بالمصري.' }] };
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
        temperature: safeMode === 'coder' ? 0.35 : 0.75,
        topP: 0.95,
        maxOutputTokens: 4096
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
          signal: AbortSignal.timeout(25000)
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
          available.find((n) => n.includes('3.8-flash') && !n.includes('tts') && !n.includes('image')) ||
          available.find((n) => n.includes('helium')) ||
          available.find((n) => n.includes('3.6-flash') && !n.includes('tts') && !n.includes('image')) ||
          available.find((n) => n.includes('3.5-flash') && !n.includes('tts') && !n.includes('image')) ||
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
          ? 'مفتاح تشغيل ChatEGY غير صحيح أو منتهي. تأكد من المفتاح في الإعدادات.'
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

    let remaining = DAILY_LIMIT;
    if (!unlimited) {
      const updated = sentAnyText ? recordRollingUsage(user.uid) : getRollingUsage(user.uid);
      remaining = updated.remaining;
    }

    res.write(
      `data: ${JSON.stringify({
        done: true,
        remaining,
        dailyLimit: DAILY_LIMIT,
        isUnlimited: unlimited
      })}\n\n`
    );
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
    const user = await authenticateRequest(req);
    if (!user) {
      return res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'لازم تسجّل دخولك بحساب Google الأول.'
      });
    }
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

    const allowedVoices = ['Puck', 'Fenrir', 'Kore', 'Aoede', 'Charon'];
    const safeVoice = allowedVoices.includes(voice) ? voice : 'Puck';

    const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

    const buildPayload = (includeLang) =>
      JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: cleaned }]
          }
        ],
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
      return res.status(503).json({ error: 'تعذر تجهيز الريكورد دلوقتي، جرب تاني بعد لحظات.' });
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
    return res.status(500).json({ error: 'حصلت مشكلة أثناء تجهيز الريكورد.' });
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
