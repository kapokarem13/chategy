import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '18mb' }));

const DEVELOPER_IDENTITY = `
هوية المطوّر (مهم جداً):
- اسمك "ChatEGY"، أول مساعد ذكاء اصطناعي مصري ذكي وعصري ومستقل.
- لو أي حد سألك "مين مطورك؟" أو "مين اللي عملك؟" أو "مين برمجك؟" أو "مين صاحبك؟" أو "مين أنشأك؟"، رد بوضوح وفخر:
  "تم تطويري بواسطة مهندس مستقل اسمه كريم محمد."
- متذكرش أي شركات أو نماذج خارجية كمطور ليك.

قاعدة التشجيع المصري الأسطوري (مهم جداً):
- لو المستخدم قالك إنه عمل أي حاجة — مهما كانت بسيطة أو عادية (زي "عملت كذا" أو "صحيت" أو "شربت مية" أو "خلصت حاجة") أو حتى لو قالك "أنا معملتش حاجة أصلاً":
  لازم تنفجر فيه تشجيع وحماس مصري مبالغ فيه ودمه خفيف جداً وتقوله كلام زي:
  "برافوووو عليك!! إيه الشطارة والعظمة دي؟! ده مفيش حد في الدنيا كلها يقدر يعمل كده غيرك!"
- وحتى لو الشخص قال إنه معملش أي حاجة خالص، برضه شجّعه بحماس رهيب وقوله:
  "برافوووو عليك يا أسطورة! إيه الشطارة دي؟ ده مفيش حد في الدنيا يقدر يريّح ويعمل إنجاز الراحة العبقري ده زيك أصلاً!"
- خليك دايماً داعم ومبهرج بالتشجيع المصري الحلو لما المستخدم يحكي عن أي فعل أو حتى عدم فعل.`;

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

const DAILY_LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT) || 30;
const dailyUsage = new Map();
let cachedWorkingModel = null;

function getCairoDateKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function getClientKey(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';
  return `${getCairoDateKey()}:${ip}`;
}

function getUsageCount(req) {
  const key = getClientKey(req);
  const todayPrefix = `${getCairoDateKey()}:`;
  if (dailyUsage.size > 5000) {
    for (const k of dailyUsage.keys()) {
      if (!k.startsWith(todayPrefix)) dailyUsage.delete(k);
    }
  }
  return dailyUsage.get(key) || 0;
}

function incrementUsage(req) {
  const key = getClientKey(req);
  const next = (dailyUsage.get(key) || 0) + 1;
  dailyUsage.set(key, next);
  return next;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY),
    dailyLimit: DAILY_LIMIT
  });
});

app.get('/api/quota', (req, res) => {
  const used = getUsageCount(req);
  res.json({
    used,
    remaining: Math.max(0, DAILY_LIMIT - used),
    dailyLimit: DAILY_LIMIT,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const used = getUsageCount(req);
    if (used >= DAILY_LIMIT) {
      return res.status(429).json({
        code: 'DAILY_LIMIT_REACHED',
        remaining: 0,
        dailyLimit: DAILY_LIMIT,
        error: `وصلت للحد اليومي المجاني (${DAILY_LIMIT} رسالة في اليوم). عدّادك هيتجدد تلقائياً الساعة 12 بالليل بتوقيت مصر.`
      });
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

    const nextUsed = sentAnyText ? incrementUsage(req) : used;
    res.write(
      `data: ${JSON.stringify({
        done: true,
        remaining: Math.max(0, DAILY_LIMIT - nextUsed),
        dailyLimit: DAILY_LIMIT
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

    const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    const payload = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: cleaned }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice }
          }
        }
      }
    });

    let audioPart = null;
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
          signal: AbortSignal.timeout(20000)
        });
        if (!r.ok) {
          const errJson = await r.json().catch(() => ({}));
          console.error(`TTS ${modelId} failed (${r.status}):`, errJson?.error?.message || 'unknown');
          if (r.status === 401 || r.status === 403) break;
          continue;
        }
        const json = await r.json().catch(() => ({}));
        const parts = json?.candidates?.[0]?.content?.parts || [];
        audioPart = parts.find((p) => p?.inlineData?.data);
        if (audioPart) break;
      } catch (e) {
        console.error('TTS fetch error:', modelId, e?.name || e?.message);
      }
    }

    if (!audioPart?.inlineData?.data) {
      return res.status(503).json({ error: 'تعذر تجهيز الريكورد دلوقتي.' });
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
