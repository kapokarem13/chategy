import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Code2,
  Compass,
  Copy,
  Download,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Save,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser
} from './firebase.js';
import Background3D from './Background3D.jsx';
import VoiceNotePlayer from './VoiceNotePlayer.jsx';

const MODES = [
  { id: 'general', label: 'ChatEGY العام', icon: Sparkles },
  { id: 'tutor', label: 'المُدرّس المصري', icon: BookOpen },
  { id: 'coder', label: 'البشمهندس (برمجة)', icon: Code2 },
  { id: 'marketing', label: 'التسويق والمحتوى', icon: Megaphone },
  { id: 'guide', label: 'دليل مصر', icon: Compass }
];

const QUICK_CHIPS = [
  {
    label: 'مين مطورك؟',
    prompt: 'عرفني بنفسك ومين مطورك بالمصري؟',
    mode: 'general'
  },
  {
    label: 'ذاكر معايا',
    prompt: 'اشرحلي قانون أوم والفرق بين التيار والجهد والمقاومة بمثال سهل بالمصري.',
    mode: 'tutor'
  },
  {
    label: 'اكتبلي كود',
    prompt: 'اكتبلي كود صفحة هبوط عصرية بالعربي باستخدام HTML وCSS واشرحه بالمصري.',
    mode: 'coder'
  },
  {
    label: 'سكريبت تيك توك',
    prompt: 'اكتبلي سكريبت فيديو تيك توك 30 ثانية لبراند مصري جديد بأسلوب شبابي.',
    mode: 'marketing'
  }
];

function ChatEgyEmblem({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.5L20.5 12L12 21.5L3.5 12L12 2.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M12 7.2L16.2 12L12 16.8L7.8 12L12 7.2Z" fill="currentColor" />
    </svg>
  );
}

function parseMessageBlocks(text) {
  const parts = [];
  const regex = /```(\w*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    parts.push({
      type: 'code',
      lang: match[1] || 'code',
      content: match[2].trimEnd()
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return parts;
}

function cleanTextForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' كود برمجي ')
    .replace(/[*_`#>~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function CodeBlock({ lang, content }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="code-block">
      <div className="code-header">
        <span>{lang}</span>
        <button type="button" className="copy-code-btn" onClick={handleCopy}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'اتنسخ' : 'نسخ'}
        </button>
      </div>
      <pre>
        <code>{content}</code>
      </pre>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('general');
  const [tone, setTone] = useState('egyptian');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [authFallbackUrl, setAuthFallbackUrl] = useState('');
  const [hasServerKey, setHasServerKey] = useState(true);
  const [customApiKey, setCustomApiKey] = useState(() => {
    try {
      return sessionStorage.getItem('chategy_session_key') || '';
    } catch {
      return '';
    }
  });
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true
  );
  const [savingNotice, setSavingNotice] = useState('');
  const [quota, setQuota] = useState({ remaining: 30, dailyLimit: 30, isUnlimited: false });

  // Multimodal attachments, screen share, voice, and PWA install
  const [attachments, setAttachments] = useState([]);
  const [screenActive, setScreenActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceName, setVoiceName] = useState('Puck');
  const [speakingIdx, setSpeakingIdx] = useState(-1);
  const [installPrompt, setInstallPrompt] = useState(null);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const screenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);
  const recognitionRef = useRef(null);

  const buildApiHeaders = async (includeJson = true) => {
    const headers = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (customApiKey) headers['x-gemini-api-key'] = customApiKey;
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Token refresh failed
      }
    }
    return headers;
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const headers = await buildApiHeaders(false);
        const r = await fetch('/api/quota', { headers });
        const d = await r.json();
        if (!active) return;
        if (typeof d.remaining === 'number' && typeof d.dailyLimit === 'number') {
          setQuota({
            remaining: d.remaining,
            dailyLimit: d.dailyLimit,
            isUnlimited: Boolean(d.isUnlimited)
          });
        }
        if (typeof d.hasServerKey === 'boolean') {
          setHasServerKey(d.hasServerKey);
        }
      } catch {
        // Ignore network errors
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  useEffect(() => {
    return () => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    let unsubConvs = null;
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (unsubConvs) {
        unsubConvs();
        unsubConvs = null;
      }

      if (!currentUser) {
        setConversations([]);
        return;
      }

      const q = query(
        collection(db, 'conversations'),
        where('ownerId', '==', currentUser.uid)
      );

      unsubConvs = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          setConversations(items);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'conversations');
          } catch {
            setErrorMsg('تعذر تحميل المحادثات المحفوظة. جرب تحديث الصفحة.');
          }
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubConvs) unsubConvs();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' });
  }, [messages.length, loading, streaming]);

  const speakText = (rawText, msgIndex = -1) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    if (msgIndex >= 0 && speakingIdx === msgIndex) {
      setSpeakingIdx(-1);
      return;
    }

    const cleaned = cleanTextForSpeech(rawText);
    if (!cleaned) return;

    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'ar-EG';
    utter.rate = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-eg')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arabicVoice) utter.voice = arabicVoice;

    utter.onstart = () => setSpeakingIdx(msgIndex);
    utter.onend = () => setSpeakingIdx(-1);
    utter.onerror = () => setSpeakingIdx(-1);

    window.speechSynthesis.speak(utter);
  };

  const generateVoiceNote = async (rawText, msgCreatedAt, autoPlay = true) => {
    const text = cleanTextForSpeech(rawText);
    if (!text) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.createdAt === msgCreatedAt ? { ...m, audioLoading: true } : m
      )
    );

    try {
      const headers = await buildApiHeaders(true);

      const r = await fetch('/api/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text, voice: voiceName })
      });

      if (!r.ok) {
        throw new Error('TTS unavailable');
      }

      const data = await r.json();
      if (!data?.audioBase64) throw new Error('No audio');

      const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      setMessages((prev) =>
        prev.map((m) =>
          m.createdAt === msgCreatedAt
            ? { ...m, audioLoading: false, audioUrl, autoPlayAudio: autoPlay }
            : m
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.createdAt === msgCreatedAt ? { ...m, audioLoading: false } : m
        )
      );
      speakText(rawText);
    }
  };

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    setInstallPrompt(null);
  };

  const handleFilePick = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded = [];
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg(`الملف "${file.name}" أكبر من 10 ميجا. اختار ملف أصغر.`);
        continue;
      }

      if (file.type.startsWith('image/') || file.type === 'application/pdf') {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
        if (base64) {
          loaded.push({
            id: `${Date.now()}-${Math.random()}`,
            kind: 'inline',
            name: file.name,
            mimeType: file.type,
            data: base64,
            previewUrl: file.type.startsWith('image/') ? dataUrl : ''
          });
        }
      } else {
        const content = await file.text().catch(() => '');
        if (content) {
          loaded.push({
            id: `${Date.now()}-${Math.random()}`,
            kind: 'text',
            name: file.name,
            mimeType: file.type || 'text/plain',
            content: content.slice(0, 20000)
          });
        }
      }
    }

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded].slice(0, 4));
      setErrorMsg('');
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenActive(false);
  };

  const toggleScreenShare = async () => {
    if (screenActive) {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('مشاركة الشاشة المباشرة غير مدعومة في المتصفح ده — تقدر تاخد سكرين شوت وترفعه بزر المرفقات 📎.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 15 } },
        audio: false
      });
      screenStreamRef.current = stream;
      setScreenActive(true);
      setErrorMsg('');

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => stopScreenShare();
      }

      setTimeout(() => {
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
          screenVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setErrorMsg('تم إلغاء مشاركة الشاشة.');
    }
  };

  const captureScreenFrame = () => {
    const video = screenVideoRef.current;
    if (!screenActive || !video || !video.videoWidth || !video.videoHeight) return null;
    const maxW = 1280;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    const base64 = dataUrl.split(',')[1] || '';
    if (!base64) return null;
    return {
      id: `screen-${Date.now()}`,
      kind: 'inline',
      name: 'لقطة الشاشة',
      mimeType: 'image/jpeg',
      data: base64,
      previewUrl: dataUrl
    };
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('التعرف على الصوت غير مدعوم في المتصفح ده — جرب Chrome على الموبايل أو الكمبيوتر.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const rec = new SpeechRec();
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;

    let finalTranscript = '';

    rec.onstart = () => {
      setIsListening(true);
      setErrorMsg('');
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += chunk;
        else interim += chunk;
      }
      setInput((finalTranscript + interim).trim());
    };

    rec.onerror = () => {
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) {
        setVoiceMode(true);
        sendMessage(spoken, undefined, true);
      }
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setAuthFallbackUrl('');
    try {
      return await signInWithGoogle();
    } catch (err) {
      const code = err?.code || '';
      if (
        window.self !== window.top ||
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthFallbackUrl(getStandaloneUrl());
      }
      setErrorMsg('ماقدرناش نفتح نافذة تسجيل الدخول هنا. افتح التطبيق في متصفح مستقل وجرب تاني.');
      return null;
    }
  };

  const persistConversation = async (nextMessages, nextMode, nextTone, existingId, targetUser) => {
    const activeUser = targetUser || auth.currentUser;
    if (!activeUser || nextMessages.length === 0) return existingId;

    const firstUserMsg = nextMessages.find((m) => m.role === 'user')?.text || 'محادثة جديدة';
    const title = firstUserMsg.trim().slice(0, 110) || 'محادثة جديدة';
    const now = Date.now();
    const boundedMessages = nextMessages.slice(-100).map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      text: String(m.text || '').slice(0, 8000),
      createdAt: Number(m.createdAt) || now
    }));

    try {
      if (existingId) {
        await updateDoc(doc(db, 'conversations', existingId), {
          title,
          mode: nextMode,
          tone: nextTone,
          messages: boundedMessages,
          updatedAt: now
        });
        return existingId;
      }

      const ref = await addDoc(collection(db, 'conversations'), {
        ownerId: activeUser.uid,
        title,
        mode: nextMode,
        tone: nextTone,
        messages: boundedMessages,
        createdAt: now,
        updatedAt: now
      });
      setActiveConvId(ref.id);
      return ref.id;
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          existingId ? `conversations/${existingId}` : 'conversations'
        );
      } catch {
        setErrorMsg('حصلت مشكلة أثناء حفظ المحادثة.');
      }
      return existingId;
    }
  };

  const handleSaveClick = async () => {
    if (messages.length === 0) return;
    let currentUser = auth.currentUser;
    if (!currentUser) {
      currentUser = await handleGoogleSignIn();
      if (!currentUser) return;
    }
    await persistConversation(messages, mode, tone, activeConvId, currentUser);
    setSavingNotice('تم الحفظ');
    setTimeout(() => setSavingNotice(''), 2000);
  };

  const handleDeleteConversation = async (convId, e) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'conversations', convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}`);
      } catch {
        setErrorMsg('تعذر حذف المحادثة.');
      }
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setAttachments([]);
    setErrorMsg('');
    if (window.innerWidth <= 860) setSidebarOpen(false);
  };

  const openConversation = (conv) => {
    setActiveConvId(conv.id);
    setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    setMode(conv.mode || 'general');
    setTone(conv.tone || 'egyptian');
    setErrorMsg('');
    if (window.innerWidth <= 860) setSidebarOpen(false);
  };

  const sendMessage = async (textOverride, modeOverride, speakReplyOverride = false) => {
    const rawText = (textOverride ?? input).trim();
    const screenFrame = captureScreenFrame();
    const outgoingAttachments = [
      ...attachments,
      ...(screenFrame ? [screenFrame] : [])
    ];

    if ((!rawText && outgoingAttachments.length === 0) || loading || streaming) return;

    const text = rawText || 'شوف المرفق ده واشرحلي بالمصري.';
    const activeMode = modeOverride || mode;
    if (modeOverride) setMode(modeOverride);

    setErrorMsg('');
    setInput('');
    setAttachments([]);

    const uiAttachments = outgoingAttachments.map((a) => ({
      name: a.name,
      previewUrl: a.previewUrl || ''
    }));

    const userMsg = {
      role: 'user',
      text,
      attachments: uiAttachments,
      createdAt: Date.now()
    };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setLoading(true);

    try {
      const headers = await buildApiHeaders(true);

      const apiMessages = updatedMessages.map((m) => ({
        role: m.role,
        text: m.text
      }));

      const apiAttachments = outgoingAttachments.map((a) =>
        a.kind === 'inline'
          ? { kind: 'inline', mimeType: a.mimeType, data: a.data, name: a.name }
          : { kind: 'text', name: a.name, content: a.content }
      );

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: apiMessages,
          mode: activeMode,
          tone,
          attachments: apiAttachments
        })
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok || !contentType.includes('text/event-stream')) {
        const data = await res.json().catch(() => ({}));
        if (typeof data?.remaining === 'number' && typeof data?.dailyLimit === 'number') {
          setQuota({
            remaining: data.remaining,
            dailyLimit: data.dailyLimit,
            isUnlimited: Boolean(data.isUnlimited)
          });
        }
        if (data?.code === 'MISSING_API_KEY' || data?.code === 'INVALID_API_KEY') {
          setShowKeyModal(true);
        }
        setErrorMsg(data?.error || 'حصلت مشكلة أثناء التواصل مع ChatEGY.');
        setLoading(false);
        return;
      }

      const botTimestamp = Date.now();
      setLoading(false);
      setStreaming(true);

      let pendingQueue = '';
      let displayedText = '';
      let streamFinished = false;
      let rafId = 0;

      setMessages([...updatedMessages, { role: 'model', text: '', createdAt: botTimestamp }]);

      const flushFrame = () => {
        if (pendingQueue.length > 0) {
          const step = pendingQueue.length > 60 ? 24 : pendingQueue.length > 20 ? 12 : 6;
          displayedText += pendingQueue.slice(0, step);
          pendingQueue = pendingQueue.slice(step);
          setMessages([
            ...updatedMessages,
            { role: 'model', text: displayedText, createdAt: botTimestamp }
          ]);
        }
        if (!streamFinished || pendingQueue.length > 0) {
          rafId = requestAnimationFrame(flushFrame);
        } else {
          setStreaming(false);
        }
      };
      rafId = requestAnimationFrame(flushFrame);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let fullReply = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const evt = JSON.parse(payload);
            if (evt.token) {
              fullReply += evt.token;
              pendingQueue += evt.token;
            }
            if (typeof evt.remaining === 'number' && typeof evt.dailyLimit === 'number') {
              setQuota({
                remaining: evt.remaining,
                dailyLimit: evt.dailyLimit,
                isUnlimited: Boolean(evt.isUnlimited)
              });
            }
            if (evt.error) {
              setErrorMsg(evt.error);
            }
          } catch {
            // Ignore malformed SSE event
          }
        }
      }

      streamFinished = true;

      const waitDrain = () =>
        new Promise((resolve) => {
          const check = () => {
            if (pendingQueue.length === 0) {
              cancelAnimationFrame(rafId);
              resolve();
            } else {
              setTimeout(check, 40);
            }
          };
          check();
        });
      await waitDrain();

      const finalReply = fullReply.trim();
      setStreaming(false);

      if (finalReply) {
        const finalMessages = [
          ...updatedMessages,
          { role: 'model', text: finalReply, createdAt: botTimestamp }
        ];
        setMessages(finalMessages);

        if (voiceMode || speakReplyOverride) {
          generateVoiceNote(finalReply, botTimestamp, true);
        }

        if (auth.currentUser) {
          await persistConversation(finalMessages, activeMode, tone, activeConvId, auth.currentUser);
        }
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالسيرفر، تأكد من الإنترنت وجرب تاني.');
      setLoading(false);
      setStreaming(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const saveKeyFromModal = (e) => {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    setCustomApiKey(trimmed);
    try {
      if (trimmed) sessionStorage.setItem('chategy_session_key', trimmed);
      else sessionStorage.removeItem('chategy_session_key');
    } catch {
      // Ignore storage errors
    }
    setShowKeyModal(false);
    setErrorMsg('');
  };

  const currentModeLabel = MODES.find((m) => m.id === mode)?.label || 'ChatEGY العام';

  const composerElement = (
    <div className="composer-stack">
      {screenActive && (
        <div className="screen-preview-bar">
          <div className="screen-preview-info">
            <span className="screen-live-dot" />
            <video ref={screenVideoRef} className="screen-thumb" muted playsInline />
            <span className="screen-preview-text">مشاركة الشاشة شغالة — ChatEGY شايف شاشتك</span>
          </div>
          <button type="button" className="screen-stop-btn" onClick={stopScreenShare}>
            إيقاف
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="attachments-strip">
          {attachments.map((att) => (
            <div key={att.id} className="att-chip">
              {att.previewUrl ? (
                <img src={att.previewUrl} alt={att.name} />
              ) : (
                <FileText size={16} />
              )}
              <span>{att.name}</span>
              <button
                type="button"
                className="att-remove"
                aria-label="حذف المرفق"
                onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        className="composer-form"
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.txt,.md,.js,.jsx,.ts,.tsx,.py,.html,.css,.json,.csv"
          style={{ display: 'none' }}
          onChange={handleFilePick}
        />

        <div className="composer-tools">
          <button
            type="button"
            className="tool-btn"
            title="إرفاق صورة أو ملف"
            aria-label="إرفاق صورة أو ملف"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || streaming}
          >
            <Paperclip size={18} />
          </button>

          <button
            type="button"
            className={`tool-btn ${screenActive ? 'active' : ''}`}
            title={screenActive ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
            aria-label="مشاركة الشاشة"
            onClick={toggleScreenShare}
            disabled={loading || streaming}
          >
            {screenActive ? <MonitorOff size={18} /> : <Monitor size={18} />}
          </button>

          <button
            type="button"
            className={`tool-btn ${isListening ? 'recording' : ''}`}
            title={isListening ? 'إيقاف الاستماع' : 'اتكلم بالمصري'}
            aria-label="التحدث بالصوت"
            onClick={toggleVoiceInput}
            disabled={loading || streaming}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        </div>

        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isListening ? 'اتكلم دلوقتي، ChatEGY سامعك...' : 'اسأل ChatEGY أي حاجة...'}
          disabled={loading || streaming}
        />

        <button
          type="submit"
          className="send-btn"
          disabled={loading || streaming || (!input.trim() && attachments.length === 0 && !screenActive)}
          aria-label="إرسال"
        >
          <ArrowUp size={19} />
        </button>
      </form>
    </div>
  );

  if (!authReady) {
    return (
      <div className="app-shell">
        <Background3D />
        <div className="auth-gate-screen">
          <div className="auth-gate-card">
            <div className="hero-emblem">
              <ChatEgyEmblem size={30} />
            </div>
            <h2>ChatEGY</h2>
            <p>جاري التحميل...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-shell">
        <Background3D />
        <div className="auth-gate-screen">
          <div className="auth-gate-card">
            <div className="hero-emblem">
              <ChatEgyEmblem size={32} />
            </div>
            <h2>أهلاً بيك في ChatEGY</h2>
            <p>
              أول مساعد ذكاء اصطناعي مصري بالصوت والريكوردات والصور ومشاركة الشاشة.
              سجّل دخولك بحساب Google عشان تبدأ فوراً!
            </p>

            {errorMsg && (
              <div className="banner error" role="alert" style={{ width: '100%', margin: 0 }}>
                <span>{errorMsg}</span>
                {authFallbackUrl && (
                  <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                    Open in Browser to Sign In
                  </a>
                )}
              </div>
            )}

            <button type="button" className="google-gate-btn" onClick={handleGoogleSignIn}>
              <LogIn size={19} />
              تسجيل الدخول بحساب Google للمتابعة
            </button>

            {installPrompt && (
              <button type="button" className="install-btn" onClick={handleInstallApp}>
                <Download size={16} />
                تثبيت تطبيق ChatEGY
              </button>
            )}

            <div className="auth-gate-foot">
              تطوير كريم محمد • 30 رسالة مجانية متجددة كل 24 ساعة
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Background3D />

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sidebar ${sidebarOpen ? '' : 'collapsed'}`}>
        <div className="sidebar-top">
          <div className="brand">
            <div className="brand-mark">
              <ChatEgyEmblem size={19} />
            </div>
            <span className="brand-title">ChatEGY</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="إغلاق القائمة"
            title="إغلاق القائمة"
          >
            <PanelRightClose size={18} />
          </button>
        </div>

        <button type="button" className="new-chat-btn" onClick={startNewChat}>
          <MessageSquarePlus size={17} />
          محادثة جديدة
        </button>

        <div className="sidebar-scroll">
          <div className="sidebar-group">
            <div className="sidebar-label">أوضاع ChatEGY</div>
            {MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`sidebar-mode-btn ${mode === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setMode(m.id);
                    if (window.innerWidth <= 860) setSidebarOpen(false);
                  }}
                >
                  <Icon size={16} />
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="sidebar-group">
            <div className="sidebar-label">أسلوب الكلام</div>
            <select
              className="sidebar-tone-select"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              aria-label="أسلوب الكلام"
            >
              <option value="egyptian">لهجة مصرية طبيعية</option>
              <option value="bilingual">مصري + مصطلحات إنجليزية</option>
              <option value="arabic">فصحى مبسطة</option>
            </select>
          </div>

          <div className="sidebar-group">
            <div className="sidebar-label">صوت الريكورد</div>
            <select
              className="sidebar-tone-select"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              aria-label="صوت الريكورد"
            >
              <option value="Puck">شاب مصري مرح (افتراضي)</option>
              <option value="Fenrir">شاب مصري تقيل وهادي</option>
              <option value="Kore">بنت مصرية</option>
              <option value="Aoede">صوت دافئ ورايق</option>
            </select>
          </div>

          <div className="sidebar-group">
            <div className="sidebar-label">المحادثات</div>
            {!authReady ? (
              <div className="conv-empty">جاري التحميل...</div>
            ) : !user ? (
              <div className="conv-empty">سجّل دخولك لحفظ محادثاتك والرجوع لها في أي وقت.</div>
            ) : conversations.length === 0 ? (
              <div className="conv-empty">لا توجد محادثات محفوظة بعد.</div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  role="button"
                  tabIndex={0}
                  className={`conv-item ${activeConvId === conv.id ? 'active' : ''}`}
                  onClick={() => openConversation(conv)}
                  onKeyDown={(e) => e.key === 'Enter' && openConversation(conv)}
                >
                  <span className="conv-title">{conv.title}</span>
                  <button
                    type="button"
                    className="conv-delete"
                    title="حذف المحادثة"
                    onClick={(e) => handleDeleteConversation(conv.id, e)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="sidebar-footer">
          {installPrompt && (
            <button type="button" className="install-btn" onClick={handleInstallApp}>
              <Download size={16} />
              تثبيت تطبيق ChatEGY
            </button>
          )}

          <div
            className="quota-card"
            title={
              quota.isUnlimited
                ? 'حساب المطوّر — استخدام غير محدود'
                : 'كل رسالة بتستخدمها بتتجدد تلقائياً بعد 24 ساعة من وقت إرسالها'
            }
          >
            <div className="quota-row">
              <span>{quota.isUnlimited ? 'حساب المطوّر' : 'رصيدك (24 ساعة)'}</span>
              <strong>
                {quota.isUnlimited
                  ? 'غير محدود ∞'
                  : `${quota.remaining} / ${quota.dailyLimit} رسالة`}
              </strong>
            </div>
            <div className="quota-bar">
              <div
                className="quota-fill"
                style={{
                  width: quota.isUnlimited
                    ? '100%'
                    : `${Math.max(0, Math.min(100, (quota.remaining / quota.dailyLimit) * 100))}%`
                }}
              />
            </div>
          </div>

          {!hasServerKey && (
            <button
              type="button"
              className="footer-btn"
              onClick={() => {
                setKeyDraft(customApiKey);
                setShowKeyModal(true);
              }}
            >
              <KeyRound size={16} />
              إعدادات التفعيل
            </button>
          )}

          {user ? (
            <div className="user-card">
              {user.photoURL && (
                <img className="user-avatar" src={user.photoURL} alt={user.displayName || 'User'} />
              )}
              <div className="user-info">
                <div className="user-name">{user.displayName || 'مستخدم ChatEGY'}</div>
                <div className="user-email">{user.email}</div>
              </div>
              <button
                type="button"
                className="icon-btn"
                title="تسجيل الخروج"
                onClick={() => signOutUser()}
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <button type="button" className="footer-btn" onClick={handleGoogleSignIn}>
              <LogIn size={16} />
              تسجيل الدخول بـ Google
            </button>
          )}
        </div>
      </aside>

      <main className="main-area">
        <header className="minimal-header">
          <div className="header-right">
            {!sidebarOpen && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="فتح القائمة"
                title="فتح القائمة"
              >
                <PanelRightOpen size={20} />
              </button>
            )}
            <div className="model-chip">
              ChatEGY
              <span>{currentModeLabel}</span>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className={`voice-toggle ${voiceMode ? 'active' : ''}`}
              onClick={() => {
                const next = !voiceMode;
                setVoiceMode(next);
                if (!next && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setSpeakingIdx(-1);
                }
              }}
              title="الرد بريكوردات صوتية تلقائياً"
            >
              {voiceMode ? <Volume2 size={15} /> : <VolumeX size={15} />}
              {voiceMode ? 'الريكوردات شغالة' : 'رد بريكورد'}
            </button>

            {messages.length > 0 && (
              <button type="button" className="save-chip" onClick={handleSaveClick}>
                <Save size={15} />
                {savingNotice || (user ? 'محفوظة' : 'حفظ')}
              </button>
            )}
          </div>
        </header>

        {errorMsg && (
          <div className="banner error" role="alert">
            <span>{errorMsg}</span>
            {authFallbackUrl && (
              <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                Open in Browser to Sign In
              </a>
            )}
          </div>
        )}

        {messages.length === 0 ? (
          <section className="empty-stage">
            <div className="empty-hero">
              <div className="hero-emblem">
                <ChatEgyEmblem size={30} />
              </div>
              <h2>أهلاً بيك في ChatEGY</h2>
              <p>أول مساعد ذكاء اصطناعي مصري — ريكوردات، صور، ملفات، ومشاركة شاشة</p>
            </div>

            <div className="centered-composer">{composerElement}</div>

            <div className="suggestion-chips">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className="suggestion-chip"
                  onClick={() => sendMessage(chip.prompt, chip.mode)}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            <section className="chat-scroll">
              <div className="chat-container">
                {messages.map((msg, idx) => {
                  const isLastStreaming =
                    streaming && msg.role === 'model' && idx === messages.length - 1;
                  return (
                    <div key={`${msg.createdAt}-${idx}`} className={`msg-row ${msg.role}`}>
                      {msg.role === 'model' && (
                        <div className="msg-avatar">
                          <ChatEgyEmblem size={16} />
                        </div>
                      )}
                      <div className="msg-bubble">
                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <div className="msg-attachments">
                            {msg.attachments.map((att, aIdx) =>
                              att.previewUrl ? (
                                <img
                                  key={aIdx}
                                  className="msg-att-img"
                                  src={att.previewUrl}
                                  alt={att.name}
                                />
                              ) : (
                                <span key={aIdx} className="msg-att-file">
                                  <FileText size={13} />
                                  {att.name}
                                </span>
                              )
                            )}
                          </div>
                        )}

                        {parseMessageBlocks(msg.text).map((part, pIdx, arr) =>
                          part.type === 'code' ? (
                            <CodeBlock key={pIdx} lang={part.lang} content={part.content} />
                          ) : (
                            <p key={pIdx} className="msg-paragraph">
                              {part.content}
                              {isLastStreaming && pIdx === arr.length - 1 && (
                                <span className="stream-cursor" />
                              )}
                            </p>
                          )
                        )}
                        {isLastStreaming && msg.text.length === 0 && (
                          <span className="stream-cursor" />
                        )}

                        {msg.audioLoading && (
                          <div className="vn-loading">
                            <Mic size={14} />
                            جاري تجهيز الريكورد...
                          </div>
                        )}

                        {msg.audioUrl && (
                          <VoiceNotePlayer src={msg.audioUrl} autoPlay={Boolean(msg.autoPlayAudio)} />
                        )}

                        {msg.role === 'model' && !isLastStreaming && msg.text && !msg.audioUrl && !msg.audioLoading && (
                          <div className="msg-actions">
                            <button
                              type="button"
                              className="msg-action-btn"
                              onClick={() => generateVoiceNote(msg.text, msg.createdAt, true)}
                            >
                              <Mic size={13} />
                              ريكورد صوتي
                            </button>
                            <button
                              type="button"
                              className={`msg-action-btn ${speakingIdx === idx ? 'active' : ''}`}
                              onClick={() => speakText(msg.text, idx)}
                            >
                              {speakingIdx === idx ? <VolumeX size={13} /> : <Volume2 size={13} />}
                              {speakingIdx === idx ? 'إيقاف' : 'قراءة سريعة'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {loading && (
                  <div className="msg-row model">
                    <div className="msg-avatar">
                      <ChatEgyEmblem size={16} />
                    </div>
                    <div className="msg-bubble">
                      <div className="typing-dots" aria-label="ChatEGY بيفكر">
                        <span />
                        <span />
                        <span />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </section>

            <div className="composer-wrap">
              {composerElement}
              <div className="composer-hint">
                ChatEGY — تطوير كريم محمد • ذكاء اصطناعي مصري
              </div>
            </div>
          </>
        )}
      </main>

      {showKeyModal && !hasServerKey && (
        <div className="modal-backdrop" onClick={() => setShowKeyModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveKeyFromModal}>
            <h3>تفعيل محرك ChatEGY</h3>
            <p>أدخل مفتاح التشغيل الخاص بيك عشان تبدأ المحادثة مع ChatEGY مباشرة.</p>
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="أدخل مفتاح التشغيل..."
              autoFocus
            />
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowKeyModal(false)}
              >
                إلغاء
              </button>
              <button type="submit" className="btn-primary">
                تفعيل
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
