import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Coins,
  Compass,
  Copy,
  Download,
  FastForward,
  FileText,
  Film,
  Gamepad2,
  Headphones,
  Heart,
  Image as ImageIcon,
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
  PhoneOff,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  UserRound,
  Users,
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
  signInForApkBridge,
  signInWithGoogle,
  signOutUser
} from './firebase.js';
import Background3D from './Background3D.jsx';
import VoiceNotePlayer from './VoiceNotePlayer.jsx';
import GameSandbox from './GameSandbox.jsx';
import VideoPlayerCard from './VideoPlayerCard.jsx';
import PricingModal from './PricingModal.jsx';
import RewardAdModal from './RewardAdModal.jsx';
import DonationsModal from './DonationsModal.jsx';
import CommunityChatModal from './CommunityChatModal.jsx';
import SupportModal from './SupportModal.jsx';
import ProfileModal from './ProfileModal.jsx';
import HomeDashboard from './HomeDashboard.jsx';
import { useUnreadCounts } from './useUnreadCounts.js';
import { InteractiveMcqCard, parseMessageSegments } from './InteractiveMcq.jsx';

const OWNER_EMAIL = 'kapokarem13@gmail.com';
const VALID_MODES = ['general', 'tutor', 'games', 'media', 'coder', 'marketing', 'guide'];

const MODES = [
  { id: 'general', label: 'شات إيجي العام', icon: Sparkles },
  { id: 'tutor', label: 'المذاكرة وشرح المحاضرات', icon: BookOpen },
  { id: 'games', label: 'صانع الألعاب (2D / 3D)', icon: Gamepad2 },
  { id: 'media', label: 'استوديو الصور AI', icon: ImageIcon },
  { id: 'coder', label: 'البشمهندس (برمجة ومحركات)', icon: Code2 },
  { id: 'marketing', label: 'التسويق والمحتوى', icon: Megaphone },
  { id: 'guide', label: 'دليل مصر', icon: Compass }
];

const VOICES = [
  { id: 'Puck', label: 'المصري الكاريزما (راجل - الأساسي)' },
  { id: 'Kore', label: 'المصرية الرايقة (بنت)' }
];

const QUICK_CHIPS = [
  {
    label: 'اعملّي امتحان MCQ تفاعلي 🎓',
    prompt: 'اعملّي امتحان MCQ تفاعلي من 5 أسئلة على قانون أوم والدوائر الكهربائية مع شرح كل إجابة بالمصري.',
    mode: 'tutor'
  },
  {
    label: 'اصنعلي لعبة 2D تتلعب فوراً 🎮',
    prompt: 'اصنعلي لعبة 2D ممتعة جداً (سباق فضاء وتجنب العقبات) تتلعب جوه الشات فوراً على الموبايل والكمبيوتر!',
    mode: 'games'
  },
  {
    label: 'اصنعلي لعبة 3D 🧊',
    prompt: 'اصنعلي لعبة 3D جميلة وسلسة بـ Three.js تتلعب جوه الشات فوراً!',
    mode: 'games'
  },
  {
    label: 'ساعدني أصنع لعبتي في Unity 🕹️',
    prompt: 'ساعدني خطوة بخطوة أصنع لعبة 3D لنفسي على محرك Unity أو Godot بالمصري.',
    mode: 'games'
  }
];

function getOrCreateGuestId() {
  try {
    let id = localStorage.getItem('chategy_guest_id');
    if (!id) {
      id = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('chategy_guest_id', id);
    }
    return id;
  } catch {
    return 'guest_default';
  }
}

function ChatEgyEmblem({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.2L21.6 19.5H2.4L12 2.2Z" fill="#facc15" />
      <path d="M12 2.2L21.6 19.5H12V2.2Z" fill="#eab308" />
      <path d="M12 2.2L15.4 8.3H8.6L12 2.2Z" fill="#fef08a" />
      <path
        d="M12 2.2L21.6 19.5H2.4L12 2.2Z"
        stroke="#fef08a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function parseMessageBlocks(text, isStreaming = false) {
  const parts = [];
  const regex = /```([^\n`]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const before = text.slice(lastIndex, match.index);
      if (before.trim()) parts.push({ type: 'text', content: before });
    }
    const lang = (match[1] || '').trim().toLowerCase().split(/\s+/)[0];
    const body = match[2].trimEnd();

    const looksLikePlayableHtml =
      lang === 'playgame' ||
      ((lang === 'html' || lang === 'htm' || lang === 'html5' || lang === '') &&
        (/<!doctype html|<html|<canvas|<script|three\.min\.js|requestAnimationFrame/i.test(body)));

    if (looksLikePlayableHtml) {
      parts.push({ type: 'game', content: body });
    } else if (lang === 'whiteboard') {
      parts.push({ type: 'whiteboard', content: body });
    } else {
      parts.push({ type: 'code', lang: lang || 'code', content: body });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (isStreaming && /```(playgame|html|htm|html5)/i.test(tail)) {
      const beforeFence = tail.split(/```(?:playgame|html|htm|html5)/i)[0];
      if (beforeFence.trim()) parts.push({ type: 'text', content: beforeFence });
      parts.push({ type: 'game_building' });
    } else if (isStreaming && /```whiteboard/i.test(tail)) {
      const beforeFence = tail.split(/```whiteboard/i)[0];
      if (beforeFence.trim()) parts.push({ type: 'text', content: beforeFence });
      parts.push({ type: 'wb_building' });
    } else if (tail.trim()) {
      parts.push({ type: 'text', content: tail });
    }
  }

  // If the AI split a web game into separate html + css + js blocks, stitch them into one playable game!
  if (!isStreaming && !parts.some((p) => p.type === 'game')) {
    const htmlBlocks = parts.filter((p) => p.type === 'code' && ['html', 'htm', 'html5'].includes(p.lang));
    const cssBlocks = parts.filter((p) => p.type === 'code' && p.lang === 'css');
    const jsBlocks = parts.filter((p) => p.type === 'code' && ['js', 'javascript'].includes(p.lang));
    if (htmlBlocks.length > 0 && jsBlocks.length > 0) {
      const stitchedHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#050816;color:#fff;font-family:sans-serif;overflow:hidden;}${cssBlocks.map((b) => b.content).join('\n')}</style></head>
<body>${htmlBlocks.map((b) => b.content).join('\n')}<script>${jsBlocks.map((b) => b.content).join('\n')}<\/script></body>
</html>`;
      const filtered = parts.filter(
        (p) => !(p.type === 'code' && ['html', 'htm', 'html5', 'css', 'js', 'javascript'].includes(p.lang))
      );
      filtered.push({ type: 'game', content: stitchedHtml });
      return filtered;
    }
  }

  return parts;
}

function extractWhiteboardLesson(text) {
  const match = text.match(/```whiteboard\s*([\s\S]*?)```/i);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1].trim());
    if (parsed && (parsed.title || Array.isArray(parsed.parts) || Array.isArray(parsed.steps))) {
      return parsed;
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}\u{1F1E6}-\u{1F1FF}]/gu, ' ')
    .replace(/chat\s*egy/gi, 'شات إيجي')
    .replace(/chat\s*gpt/gi, 'شات إيجي')
    .replace(/[*_`#>~|[\](){}-]/g, ' ')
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
  const unreadCounts = useUnreadCounts(user);
  const [guestMode, setGuestMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [activeConvCreatedAt, setActiveConvCreatedAt] = useState(null);
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('general');
  const [tone, setTone] = useState('egyptian');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(''); // '' | 'image' | 'video'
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
  const [showPricing, setShowPricing] = useState(false);
  const [showRewardAd, setShowRewardAd] = useState(false);
  const [showDonations, setShowDonations] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showMyProfile, setShowMyProfile] = useState(false);
  const [showCommunityChat, setShowCommunityChat] = useState(false);
  const [communityInitialSection, setCommunityInitialSection] = useState('public');
  const [orientationMode, setOrientationMode] = useState(() => {
    try {
      return localStorage.getItem('chategy_orientation') === 'portrait' ? 'portrait' : 'landscape';
    } catch {
      return 'landscape';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('chategy_orientation', orientationMode);
    } catch {
      // ignore
    }
    // Native Android APK orientation bridge (opens in Landscape by default, switches to Portrait on request!)
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setOrientation === 'function') {
        window.AndroidBridge.setOrientation(orientationMode);
      }
    } catch {
      // ignore
    }
    // Mobile browser / PWA Screen Orientation API
    try {
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      if (isMobile && window.screen?.orientation?.lock) {
        window.screen.orientation
          .lock(orientationMode === 'portrait' ? 'portrait' : 'landscape')
          .catch(() => {});
      }
    } catch {
      // ignore
    }
  }, [orientationMode]);

  const toggleOrientationMode = () => {
    setOrientationMode((prev) => (prev === 'landscape' ? 'portrait' : 'landscape'));
  };
  const [keyDraft, setKeyDraft] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true
  );
  const [savingNotice, setSavingNotice] = useState('');
  const [quota, setQuota] = useState({
    isGuest: false,
    isUnlimited: false,
    plan: 'free',
    credits: 100,
    dailyFreeRemaining: 100,
    dailyFreeLimit: 100,
    bonusCredits: 0
  });

  // Multimodal, Screen Share, Live Voice, Whiteboard, PWA
  const [attachments, setAttachments] = useState([]);
  const [screenActive, setScreenActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoPlayVoice, setAutoPlayVoice] = useState(false);
  const autoPlayVoiceRef = useRef(false);
  const [voiceName, setVoiceName] = useState('Puck');
  const [modesOpen, setModesOpen] = useState(false);
  const [voiceSettingsOpen, setVoiceSettingsOpen] = useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [liveStatus, setLiveStatus] = useState('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [whiteboardLesson, setWhiteboardLesson] = useState(null);
  const [showWhiteboard, setShowWhiteboard] = useState(true);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [copiedMsgKey, setCopiedMsgKey] = useState('');

  const handleCopyMessage = async (text, msgKey) => {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(cleanText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = cleanText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedMsgKey(msgKey);
      setTimeout(() => {
        setCopiedMsgKey((curr) => (curr === msgKey ? '' : curr));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const [liveMuted, setLiveMuted] = useState(false);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const screenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecRef = useRef(null);
  const mediaRecStreamRef = useRef(null);
  const mediaRecVadRef = useRef(null);
  const mediaRecCancelRef = useRef(false);
  const liveAudioRef = useRef(null);
  const liveVoiceOpenRef = useRef(false);
  const liveMutedRef = useRef(false);
  const liveStatusRef = useRef('idle');
  const liveHistoryRef = useRef([]);
  const liveRestartTimerRef = useRef(null);
  const voiceNameRef = useRef('Puck');
  const toneRef = useRef('egyptian');

  const isOwner = Boolean(
    user && user.emailVerified && String(user.email || '').toLowerCase() === OWNER_EMAIL
  );

  useEffect(() => {
    liveVoiceOpenRef.current = liveVoiceOpen;
  }, [liveVoiceOpen]);

  // Unified mobile Back button handler:
  // 1) Steps back ONE screen/modal inside the app instead of exiting.
  // 2) On the home screen, requires pressing Back TWICE within 2.2s to exit.
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const lastBackPressRef = useRef(0);
  const exitToastTimerRef = useRef(null);
  const backStateRef = useRef({});
  backStateRef.current = {
    showCommunityChat,
    showMyProfile,
    liveVoiceOpen,
    showPricing,
    showRewardAd,
    showDonations,
    showSupport,
    showKeyModal,
    sidebarOpen,
    hasOpenChat: messages.length > 0,
    stopLiveVoice: () => {
      setLiveVoiceOpen(false);
      liveVoiceOpenRef.current = false;
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      window.history.pushState({ chategyGuard: true }, '');
    } catch {
      return undefined;
    }

    const pushGuard = () => {
      lastBackPressRef.current = 0;
      setExitToastVisible(false);
      try {
        window.history.pushState({ chategyGuard: true }, '');
      } catch {
        // ignore
      }
    };

    const onPopState = () => {
      const st = backStateRef.current;

      // 1. Inside Community Chat (Reels / Rooms / Games / Profile / Lobby): step back 1 level
      if (st.showCommunityChat) {
        const handledInside = typeof window.__chategyHandleCommunityBack === 'function'
          ? window.__chategyHandleCommunityBack()
          : false;
        if (!handledInside) {
          setShowCommunityChat(false);
        }
        pushGuard();
        return;
      }

      // 2. Close any open modal/overlay one step at a time (never exit while anything is open)
      if (st.showMyProfile) {
        setShowMyProfile(false);
        pushGuard();
        return;
      }
      if (st.liveVoiceOpen) {
        st.stopLiveVoice();
        pushGuard();
        return;
      }
      if (st.showPricing) {
        setShowPricing(false);
        pushGuard();
        return;
      }
      if (st.showRewardAd) {
        setShowRewardAd(false);
        pushGuard();
        return;
      }
      if (st.showDonations) {
        setShowDonations(false);
        pushGuard();
        return;
      }
      if (st.showSupport) {
        setShowSupport(false);
        pushGuard();
        return;
      }
      if (st.showKeyModal) {
        setShowKeyModal(false);
        pushGuard();
        return;
      }
      if (st.sidebarOpen && window.innerWidth <= 900) {
        setSidebarOpen(false);
        pushGuard();
        return;
      }

      // 3. Inside an AI chat conversation -> step back to the Home Screen first!
      if (st.hasOpenChat) {
        setMessages([]);
        pushGuard();
        return;
      }

      // 4. Already on the Home Screen: require pressing Back TWICE within 2.2s to exit!
      const now = Date.now();
      if (now - lastBackPressRef.current < 2200) {
        lastBackPressRef.current = 0;
        setExitToastVisible(false);
        window.removeEventListener('popstate', onPopState);
        window.history.back();
        return;
      }

      lastBackPressRef.current = now;
      setExitToastVisible(true);
      clearTimeout(exitToastTimerRef.current);
      exitToastTimerRef.current = setTimeout(() => setExitToastVisible(false), 2200);
      try {
        window.history.pushState({ chategyGuard: true }, '');
      } catch {
        // ignore
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      clearTimeout(exitToastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    liveMutedRef.current = liveMuted;
  }, [liveMuted]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);

  useEffect(() => {
    toneRef.current = tone;
  }, [tone]);

  const applyQuotaUpdate = (d) => {
    if (!d || typeof d !== 'object') return;
    if (typeof d.walletToken === 'string' && d.walletToken) {
      try {
        localStorage.setItem('chategy_wallet_token', d.walletToken);
      } catch {
        // Ignore storage failure
      }
    }
    setQuota((prev) => ({
      ...prev,
      ...(typeof d.isGuest === 'boolean' ? { isGuest: d.isGuest } : {}),
      ...(typeof d.isUnlimited === 'boolean' ? { isUnlimited: d.isUnlimited } : {}),
      ...(typeof d.vipLabel === 'string' ? { vipLabel: d.vipLabel } : {}),
      plan: d.plan || prev.plan,
      credits: typeof d.credits === 'number' ? d.credits : prev.credits,
      dailyFreeRemaining:
        typeof d.dailyFreeRemaining === 'number' ? d.dailyFreeRemaining : prev.dailyFreeRemaining,
      dailyFreeLimit:
        typeof d.dailyFreeLimit === 'number' ? d.dailyFreeLimit : prev.dailyFreeLimit,
      bonusCredits: typeof d.bonusCredits === 'number' ? d.bonusCredits : prev.bonusCredits,
      adsWatchedToday:
        typeof d.adsWatchedToday === 'number' ? d.adsWatchedToday : prev.adsWatchedToday,
      adsDailyLimit:
        typeof d.adsDailyLimit === 'number' ? d.adsDailyLimit : prev.adsDailyLimit
    }));
  };

  const buildApiHeaders = async (includeJson = true) => {
    const headers = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (customApiKey) headers['x-gemini-api-key'] = customApiKey;
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Ignore token refresh failure
      }
      try {
        const walletTok = localStorage.getItem('chategy_wallet_token');
        if (walletTok) headers['x-chategy-wallet'] = walletTok;
      } catch {
        // Ignore storage failure
      }
    } else {
      headers['x-guest-id'] = getOrCreateGuestId();
    }
    return headers;
  };

  const refreshQuota = async () => {
    try {
      const headers = await buildApiHeaders(false);
      const r = await fetch('/api/quota', { headers });
      const d = await r.json();
      applyQuotaUpdate(d);
      if (typeof d.hasServerKey === 'boolean') {
        setHasServerKey(d.hasServerKey);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    refreshQuota();
  }, [user, guestMode]);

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
      if (liveAudioRef.current) {
        liveAudioRef.current.pause();
      }
    };
  }, []);

  const [savedAccounts, setSavedAccounts] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('chategy_saved_accounts') || '[]');
      return Array.isArray(raw) ? raw.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);

  useEffect(() => {
    let unsubConvs = null;
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setGuestMode(false);
        setSavedAccounts((prev) => {
          const entry = {
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || 'مستخدم ChatEGY',
            photoURL: currentUser.photoURL || ''
          };
          const merged = [entry, ...prev.filter((a) => a.uid !== entry.uid && a.email !== entry.email)].slice(0, 6);
          try {
            localStorage.setItem('chategy_saved_accounts', JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }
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
            setErrorMsg('تعذر تحميل المحادثات المحفوظة.');
          }
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubConvs) unsubConvs();
    };
  }, []);

  // Automatically verify Paymob Visa/Mastercard/Meeza return redirect and grant credits immediately
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('paymob_return') !== '1') return;
    const orderToken = sp.get('order') || '';
    const paramsObj = {};
    sp.forEach((val, key) => {
      if (key !== 'paymob_return' && key !== 'order') paramsObj[key] = val;
    });

    // Clean URL immediately so refresh never re-triggers
    window.history.replaceState({}, document.title, window.location.pathname);

    (async () => {
      try {
        const headers = await buildApiHeaders(true);
        const r = await fetch('/api/paymob/verify-return', {
          method: 'POST',
          headers,
          body: JSON.stringify({ orderToken, params: paramsObj })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data?.verified) {
          setErrorMsg(data?.error || 'لم تكتمل عملية الدفع بالفيزا.');
          return;
        }
        if (data?.quota) applyQuotaUpdate(data.quota);
        setSavingNotice(data.message || 'تم الدفع بالفيزا وتفعيل رصيدك بنجاح! 💳🎉');
        setTimeout(() => setSavingNotice(''), 7000);
      } catch {
        setErrorMsg('تعذر تأكيد عملية الفيزا تلقائياً، تواصل مع المطوّر برقم العملية.');
      }
    })();
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' });
  }, [messages.length, loading, streaming]);

  // Human studio TTS audio with explicit timeout so voice button never hangs
  const fetchHumanVoiceAudio = async (rawText) => {
    const speakable = cleanTextForSpeech(rawText);
    if (!speakable) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: String(rawText || '').slice(0, 1400), voice: voiceNameRef.current }),
        signal: controller.signal
      });
      if (!r.ok) return null;
      const data = await r.json().catch(() => ({}));
      if (!data?.audioBase64) return null;
      return `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  useEffect(() => {
    autoPlayVoiceRef.current = autoPlayVoice;
  }, [autoPlayVoice]);

  const activeVoiceJobsRef = useRef(new Set());
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const generateVoiceNote = async (rawText, msgCreatedAt, autoPlay = true) => {
    const speakable = cleanTextForSpeech(rawText);
    if (!speakable) return;
    if (activeVoiceJobsRef.current.has(msgCreatedAt)) return;
    activeVoiceJobsRef.current.add(msgCreatedAt);

    setMessages((prev) =>
      prev.map((m) => (m.createdAt === msgCreatedAt ? { ...m, audioLoading: true } : m))
    );

    try {
      let audioUrl = null;
      const retryDelays = [0, 1200];
      for (let attempt = 0; attempt < retryDelays.length; attempt++) {
        const waitMs = retryDelays[Math.min(attempt, retryDelays.length - 1)];
        if (waitMs > 0) {
          await new Promise((r) => setTimeout(r, waitMs));
          if (!messagesRef.current.some((m) => m.createdAt === msgCreatedAt)) return;
        }

        try {
          audioUrl = await fetchHumanVoiceAudio(rawText);
        } catch {
          audioUrl = null;
        }
        if (audioUrl) break;
      }

      if (!audioUrl) {
        setMessages((prev) =>
          prev.map((m) => (m.createdAt === msgCreatedAt ? { ...m, audioLoading: false } : m))
        );
        // Never play robotic browser/Google Translate voice — stay silent if natural Egyptian voice is unavailable.
        return;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.createdAt === msgCreatedAt
            ? { ...m, audioLoading: false, audioUrl, autoPlayAudio: autoPlay }
            : m
        )
      );
    } finally {
      activeVoiceJobsRef.current.delete(msgCreatedAt);
    }
  };

  const setLivePhase = (phase) => {
    liveStatusRef.current = phase;
    setLiveStatus(phase);
  };

  const clearLiveRestartTimer = () => {
    if (liveRestartTimerRef.current) {
      clearTimeout(liveRestartTimerRef.current);
      liveRestartTimerRef.current = null;
    }
  };

  const scheduleLiveListen = (delayMs = 220) => {
    clearLiveRestartTimer();
    liveRestartTimerRef.current = setTimeout(() => {
      if (
        liveVoiceOpenRef.current &&
        !liveMutedRef.current &&
        liveStatusRef.current !== 'thinking' &&
        liveStatusRef.current !== 'speaking'
      ) {
        startLiveListeningTurn();
      }
    }, delayMs);
  };

  const stopMediaRecorder = (cancel = true) => {
    mediaRecCancelRef.current = cancel;
    if (mediaRecVadRef.current) {
      try {
        mediaRecVadRef.current();
      } catch {
        // ignore
      }
      mediaRecVadRef.current = null;
    }
    if (mediaRecRef.current) {
      try {
        if (mediaRecRef.current.state !== 'inactive') {
          mediaRecRef.current.stop();
        }
      } catch {
        // ignore
      }
      if (cancel) mediaRecRef.current = null;
    }
    if (cancel && mediaRecStreamRef.current) {
      try {
        mediaRecStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      mediaRecStreamRef.current = null;
    }
  };

  const transcribeAudioBlob = async (blob) => {
    if (!blob || blob.size < 1200) return '';
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
    const audioBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    if (!audioBase64) return '';
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/transcribe', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          audioBase64,
          mimeType: (blob.type || 'audio/webm').split(';')[0]
        })
      });
      const data = await r.json().catch(() => ({}));
      return typeof data?.text === 'string' ? data.text.trim() : '';
    } catch {
      return '';
    }
  };

  const stopLiveVoice = () => {
    clearLiveRestartTimer();
    stopMediaRecorder(true);
    setLiveVoiceOpen(false);
    liveVoiceOpenRef.current = false;
    setLiveMuted(false);
    liveMutedRef.current = false;
    liveHistoryRef.current = [];
    setLivePhase('idle');
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (liveAudioRef.current) {
      try {
        liveAudioRef.current.onended = null;
        liveAudioRef.current.onerror = null;
        liveAudioRef.current.pause();
        liveAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
  };

  const handleLiveVoiceTurn = async (spokenText) => {
    if (!liveVoiceOpenRef.current || !spokenText) return;
    setLivePhase('thinking');
    setLiveTranscript(spokenText);

    try {
      const headers = await buildApiHeaders(true);
      const frame = captureScreenFrame();
      const screenPayload = frame
        ? { mimeType: frame.mimeType, data: frame.data }
        : null;

      const r = await fetch('/api/live-voice', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: spokenText,
          history: liveHistoryRef.current,
          voice: voiceNameRef.current,
          tone: toneRef.current,
          screenFrame: screenPayload
        })
      });

      const data = await r.json().catch(() => ({}));
      if (data?.quota) applyQuotaUpdate(data.quota);

      if (!liveVoiceOpenRef.current) return;

      if (!r.ok || !data?.reply) {
        if (data?.code === 'INSUFFICIENT_CREDITS') setShowPricing(true);
        setLiveTranscript(data?.error || 'مسمعتكش كويس، اتكلم تاني...');
        setLivePhase('listening');
        scheduleLiveListen(600);
        return;
      }

      // Keep Live Voice memory 100% isolated from regular text chat!
      liveHistoryRef.current = [
        ...liveHistoryRef.current.slice(-10),
        { role: 'user', text: spokenText },
        { role: 'model', text: data.reply }
      ];

      const spokenReply = cleanTextForSpeech(data.reply);
      setLiveTranscript(spokenReply);

      const resumeListening = () => {
        if (!liveVoiceOpenRef.current) return;
        setLivePhase('listening');
        scheduleLiveListen(250);
      };

      if (data.audioBase64 && liveVoiceOpenRef.current) {
        setLivePhase('speaking');
        const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        const audio = liveAudioRef.current || new Audio();
        liveAudioRef.current = audio;
        audio.pause();
        audio.src = audioUrl;
        audio.onended = () => {
          if (!liveVoiceOpenRef.current) return;
          setLivePhase('listening');
          scheduleLiveListen(150);
        };
        audio.onerror = resumeListening;
        audio.play().catch(resumeListening);
      } else {
        resumeListening();
      }
    } catch {
      if (!liveVoiceOpenRef.current) return;
      setLiveTranscript('حصل تقطع لحظي في الشبكة — اتكلم تاني...');
      setLivePhase('listening');
      scheduleLiveListen(600);
    }
  };

  const startMediaRecorderLiveTurn = async () => {
    if (!liveVoiceOpenRef.current || liveMutedRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('الميكروفون غير مدعوم في الجهاز ده.');
      stopLiveVoice();
      return;
    }

    stopMediaRecorder(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (!liveVoiceOpenRef.current || liveMutedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaRecStreamRef.current = stream;
      mediaRecCancelRef.current = false;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = chosenType ? new MediaRecorder(stream, { mimeType: chosenType }) : new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      // Voice activity detection (VAD) so Live Voice stays hands-free on mobile APK!
      let audioCtx = null;
      let vadTimer = null;
      let maxCapTimer = null;
      const cleanupVad = () => {
        if (vadTimer) {
          clearInterval(vadTimer);
          vadTimer = null;
        }
        if (maxCapTimer) {
          clearTimeout(maxCapTimer);
          maxCapTimer = null;
        }
        if (audioCtx) {
          audioCtx.close().catch(() => {});
          audioCtx = null;
        }
      };
      mediaRecVadRef.current = cleanupVad;

      recorder.onstop = async () => {
        cleanupVad();
        mediaRecVadRef.current = null;
        mediaRecRef.current = null;
        if (mediaRecStreamRef.current === stream) {
          mediaRecStreamRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);

        if (mediaRecCancelRef.current || !liveVoiceOpenRef.current || liveMutedRef.current) return;

        const blob = new Blob(chunks, { type: chosenType || recorder.mimeType || 'audio/webm' });
        if (blob.size < 1600) {
          scheduleLiveListen(250);
          return;
        }

        setLivePhase('thinking');
        setLiveTranscript('جاري فهم كلامك...');
        const spoken = await transcribeAudioBlob(blob);
        if (!liveVoiceOpenRef.current || liveMutedRef.current) return;
        if (spoken) {
          handleLiveVoiceTurn(spoken);
        } else {
          setLivePhase('listening');
          setLiveTranscript('اتكلم دلوقتي، شات إيجي سامعك...');
          scheduleLiveListen(250);
        }
      };

      mediaRecRef.current = recorder;
      recorder.start(250);
      setIsListening(true);
      setLivePhase('listening');
      setLiveTranscript('اتكلم دلوقتي، شات إيجي سامعك... (أو اضغط الكرة للإرسال)');

      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const dataArr = new Uint8Array(analyser.fftSize);
          let heardSpeech = false;
          let silenceSince = 0;

          vadTimer = setInterval(() => {
            if (!liveVoiceOpenRef.current || liveMutedRef.current || recorder.state !== 'recording') {
              cleanupVad();
              return;
            }
            analyser.getByteTimeDomainData(dataArr);
            let sum = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const v = (dataArr[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArr.length);
            if (rms > 0.022) {
              heardSpeech = true;
              silenceSince = 0;
            } else if (heardSpeech) {
              if (!silenceSince) silenceSince = Date.now();
              else if (Date.now() - silenceSince >= 1350) {
                cleanupVad();
                if (recorder.state === 'recording') recorder.stop();
              }
            }
          }, 120);
        }
      } catch {
        // If AudioContext fails, maxCapTimer or tapping the orb still stops and sends!
      }

      maxCapTimer = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 9500);
    } catch {
      setErrorMsg('اسمح للتطبيق باستخدام الميكروفون عشان اللايف فويس يشتغل.');
      stopLiveVoice();
    }
  };

  const startLiveListeningTurn = () => {
    if (!liveVoiceOpenRef.current || liveMutedRef.current) return;
    if (liveStatusRef.current === 'thinking' || liveStatusRef.current === 'speaking') return;

    const isMobileDevice = /Android|iPhone|iPad|iPod|wv/i.test(navigator.userAgent || '');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || isMobileDevice) {
      startMediaRecorderLiveTurn();
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    const rec = new SpeechRec();
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;
    let finalTranscript = '';
    let latestInterim = '';

    rec.onstart = () => {
      setIsListening(true);
      setLivePhase('listening');
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += chunk;
        else interim += chunk;
      }
      latestInterim = interim;
      const combined = (finalTranscript + interim).trim();
      if (combined) setLiveTranscript(combined);
    };

    rec.onerror = (event) => {
      setIsListening(false);
      const errCode = event?.error || '';
      if (errCode === 'service-not-allowed' || errCode === 'audio-capture') {
        startMediaRecorderLiveTurn();
        return;
      }
      if (errCode === 'not-allowed') {
        setErrorMsg('اسمح للتطبيق باستخدام الميكروفون عشان اللايف فويس يشتغل تلقائي.');
        stopLiveVoice();
        return;
      }
      if (liveVoiceOpenRef.current && !liveMutedRef.current) {
        scheduleLiveListen(450);
      }
    };

    rec.onend = () => {
      setIsListening(false);
      if (!liveVoiceOpenRef.current || liveMutedRef.current) return;
      const spoken = (finalTranscript || latestInterim).trim();
      if (spoken) {
        handleLiveVoiceTurn(spoken);
      } else if (liveStatusRef.current !== 'thinking' && liveStatusRef.current !== 'speaking') {
        // Seamless hands-free loop: automatically keep listening without pressing any button!
        scheduleLiveListen(200);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      startMediaRecorderLiveTurn();
    }
  };

  const interruptLiveVoice = () => {
    if (!liveVoiceOpenRef.current) return;
    // In MediaRecorder mode on mobile, tapping the orb while listening immediately sends what was spoken!
    if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
      stopMediaRecorder(false);
      return;
    }
    if (liveAudioRef.current) {
      try {
        liveAudioRef.current.onended = null;
        liveAudioRef.current.pause();
        liveAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setLiveMuted(false);
    liveMutedRef.current = false;
    setLivePhase('listening');
    setLiveTranscript('اتكلم دلوقتي، شات إيجي سامعك...');
    scheduleLiveListen(80);
  };

  const toggleLiveMute = () => {
    const nextMuted = !liveMutedRef.current;
    liveMutedRef.current = nextMuted;
    setLiveMuted(nextMuted);
    if (nextMuted) {
      clearLiveRestartTimer();
      stopMediaRecorder(true);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
      if (liveStatusRef.current === 'listening') setLivePhase('muted');
    } else {
      setLivePhase('listening');
      scheduleLiveListen(120);
    }
  };

  const openLiveVoice = () => {
    clearLiveRestartTimer();
    liveHistoryRef.current = []; // Completely isolated fresh Live Voice session!
    setLiveMuted(false);
    liveMutedRef.current = false;
    setLiveVoiceOpen(true);
    liveVoiceOpenRef.current = true;
    setLivePhase('listening');
    setLiveTranscript('اتكلم على طول بدون ضغط أزرار — شات إيجي سامعك...');
    setErrorMsg('');

    // Unlock persistent Audio element on initial user click so auto-play works seamlessly on mobile & desktop
    try {
      const audio = liveAudioRef.current || new Audio();
      liveAudioRef.current = audio;
      audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      audio.play().catch(() => {});
    } catch {
      // ignore
    }

    if (window.innerWidth <= 860) setSidebarOpen(false);
    scheduleLiveListen(120);
  };

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    setInstallPrompt(null);
  };

  const handleFilePick = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    e.target.value = '';
    if (files.length === 0) return;

    if (!user) {
      setErrorMsg('رفع الصور والمستندات متاح بعد تسجيل الدخول بحساب Google.');
      return;
    }

    const loaded = [];
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg(`الملف "${file.name}" أكبر من 15 ميجا.`);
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
            content: content.slice(0, 40000)
          });
        }
      }
    }

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded].slice(0, 6));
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

    try {
      let stream = null;
      let usingCamera = false;

      if (navigator.mediaDevices?.getDisplayMedia) {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: { ideal: 5, max: 15 } },
            audio: false
          });
        } catch (dispErr) {
          // If user explicitly cancelled desktop screen picker, stop here
          if (dispErr?.name === 'NotAllowedError' || dispErr?.name === 'AbortError') {
            setErrorMsg('تم إلغاء مشاركة الشاشة.');
            return;
          }
        }
      }

      // Mobile / Android APK fallback: live rear camera vision so ChatEGY sees what you point at!
      if (!stream && navigator.mediaDevices?.getUserMedia) {
        usingCamera = true;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
            audio: false
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      if (!stream) {
        setErrorMsg('مشاركة الشاشة والكاميرا غير متاحة على الجهاز ده — تقدر ترفع صورة بزر 📎.');
        return;
      }

      screenStreamRef.current = stream;
      setScreenActive(true);
      setErrorMsg('');
      if (usingCamera) {
        setSavingNotice('📷 تم فتح الكاميرا المباشرة مع شات إيجي');
        setTimeout(() => setSavingNotice(''), 2800);
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) videoTrack.onended = () => stopScreenShare();

      setTimeout(() => {
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
          screenVideoRef.current.play().catch(() => {});
        }
      }, 60);

      // Automatically open Live Voice when Screen Share / Camera Vision starts!
      openLiveVoice();
    } catch {
      setErrorMsg('اسمح للتطبيق باستخدام الكاميرا أو الشاشة عشان الميزة تشتغل.');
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
      previewUrl: dataUrl,
      isScreenFrame: true
    };
  };

  const startMediaRecorderChatVoice = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('الميكروفون غير مدعوم في الجهاز ده.');
      return;
    }

    stopMediaRecorder(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      mediaRecStreamRef.current = stream;
      mediaRecCancelRef.current = false;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = chosenType ? new MediaRecorder(stream, { mimeType: chosenType }) : new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const maxTimer = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 20000);
      mediaRecVadRef.current = () => clearTimeout(maxTimer);

      recorder.onstop = async () => {
        clearTimeout(maxTimer);
        mediaRecVadRef.current = null;
        mediaRecRef.current = null;
        if (mediaRecStreamRef.current === stream) {
          mediaRecStreamRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);
        setSavingNotice('');

        if (mediaRecCancelRef.current) return;

        const blob = new Blob(chunks, { type: chosenType || recorder.mimeType || 'audio/webm' });
        if (blob.size < 1200) return;

        setSavingNotice('⏳ جاري تحويل صوتك لنص...');
        const spoken = await transcribeAudioBlob(blob);
        setSavingNotice('');
        if (spoken) {
          setInput(spoken);
          sendMessage(spoken, undefined, true, false);
        } else {
          setErrorMsg('مسمعتش صوت واضح — جرب تضغط المايك وتتكلم تاني.');
        }
      };

      mediaRecRef.current = recorder;
      recorder.start(250);
      setIsListening(true);
      setErrorMsg('');
      setSavingNotice('🎤 جاري التسجيل... اضغط المايك تاني للإرسال');
    } catch {
      setIsListening(false);
      setSavingNotice('');
      setErrorMsg('اسمح للتطبيق باستخدام الميكروفون عشان التسجيل الصوتي يشتغل.');
    }
  };

  const toggleVoiceInput = () => {
    // If currently recording via MediaRecorder, tap again stops and transcribes!
    if (isListening && mediaRecRef.current && mediaRecRef.current.state === 'recording') {
      stopMediaRecorder(false);
      return;
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const isMobileDevice = /Android|iPhone|iPad|iPod|wv/i.test(navigator.userAgent || '');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || isMobileDevice) {
      startMediaRecorderChatVoice();
      return;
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

    rec.onerror = (event) => {
      setIsListening(false);
      const code = event?.error || '';
      if (code === 'service-not-allowed' || code === 'audio-capture') {
        startMediaRecorderChatVoice();
      }
    };
    rec.onend = () => {
      setIsListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) sendMessage(spoken, undefined, true, false);
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      startMediaRecorderChatVoice();
    }
  };

  const handleGenerateAiImage = async (promptOverride, baseHistoryOverride = null) => {
    const prompt = (typeof promptOverride === 'string' ? promptOverride : input).trim();
    if (!prompt) {
      setErrorMsg('اكتب وصف الصورة اللي عايز شات إيجي يصنعها في خانة الرسالة الأول، وبعدها اضغط "صورة AI".');
      return;
    }
    if (loading || streaming || mediaBusy) return;

    const baseList = Array.isArray(baseHistoryOverride) ? baseHistoryOverride : messages;
    setErrorMsg('');
    setInput('');
    setMediaBusy('image');

    const userMsg = { role: 'user', text: `🎨 ${prompt}`, createdAt: Date.now() };
    const nextList = [...baseList, userMsg];
    setMessages(nextList);

    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/generate-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt })
      });
      const data = await r.json().catch(() => ({}));
      if (data?.quota) applyQuotaUpdate(data.quota);

      if (!r.ok || !data?.imageUrl) {
        if (data?.code === 'INSUFFICIENT_CREDITS') setShowPricing(true);
        setErrorMsg(data?.error || 'تعذر صناعة الصورة دلوقتي.');
        return;
      }

      const botMsg = {
        role: 'model',
        text: 'اتفضل يا فنان! دي صورتك المولّدة بالذكاء الاصطناعي من شات إيجي 🎨✨',
        generatedImageUrl: data.imageUrl,
        createdAt: Date.now()
      };
      const finalList = [...nextList, botMsg];
      setMessages(finalList);
      if (auth.currentUser) {
        await persistConversation(finalList, mode, tone, activeConvId, auth.currentUser);
      }
    } catch {
      setErrorMsg('حصلت مشكلة أثناء صناعة الصورة.');
    } finally {
      setMediaBusy('');
    }
  };

  const handleGenerateAiVideo = async (promptOverride, baseHistoryOverride = null) => {
    const prompt = (typeof promptOverride === 'string' ? promptOverride : input).trim();
    if (!prompt) {
      setErrorMsg('اكتب فكرة الفيديو اللي عايز شات إيجي يصنعه في خانة الرسالة الأول، وبعدها اضغط "فيديو AI".');
      return;
    }
    if (loading || streaming || mediaBusy) return;

    const baseList = Array.isArray(baseHistoryOverride) ? baseHistoryOverride : messages;
    setErrorMsg('');
    setInput('');
    setMediaBusy('video');

    const userMsg = { role: 'user', text: `🎬 ${prompt}`, createdAt: Date.now() };
    const nextList = [...baseList, userMsg];
    setMessages(nextList);

    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/generate-video', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt, voice: voiceName })
      });
      const data = await r.json().catch(() => ({}));
      if (data?.quota) applyQuotaUpdate(data.quota);

      if (!r.ok || (!data?.videoUrl && !data?.frames)) {
        if (data?.code === 'INSUFFICIENT_CREDITS') setShowPricing(true);
        setErrorMsg(data?.error || 'تعذر صناعة الفيديو دلوقتي.');
        return;
      }

      const botMsg = {
        role: 'model',
        text: 'جاهز يا بطل! اضغط تشغيل عشان تتفرج على الفيديو المولّد بالذكاء الاصطناعي وتقدر تحمّله كمان 🎬🔥',
        generatedVideo: data,
        createdAt: Date.now()
      };
      const finalList = [...nextList, botMsg];
      setMessages(finalList);
      if (auth.currentUser) {
        await persistConversation(finalList, mode, tone, activeConvId, auth.currentUser);
      }
    } catch {
      setErrorMsg('حصلت مشكلة أثناء صناعة الفيديو.');
    } finally {
      setMediaBusy('');
    }
  };

  const handleGoogleSignIn = async (loginHint = '') => {
    setErrorMsg('');
    setAuthFallbackUrl('');
    try {
      const hint = typeof loginHint === 'string' ? loginHint : '';
      const nextUser = await signInWithGoogle(hint);
      setAccountSwitcherOpen(false);
      return nextUser;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      if (
        window.self !== window.top ||
        code === 'auth/popup-blocked' ||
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
    const safeTitle = (firstUserMsg.trim().slice(0, 110) || 'محادثة جديدة').slice(0, 110);
    const safeMode = VALID_MODES.includes(nextMode) ? nextMode : 'general';
    const safeTone = ['egyptian', 'arabic', 'bilingual'].includes(nextTone) ? nextTone : 'egyptian';
    const now = Math.max(Date.now(), (activeConvCreatedAt || 0) + 1);

    // Strip heavy base64 images/audio before saving to Firestore so document stays well under 1 MiB
    const boundedMessages = nextMessages.slice(-60).map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      text: String(m.text || '').slice(0, 6000),
      createdAt: Number(m.createdAt) || now
    }));

    try {
      if (existingId) {
        await updateDoc(doc(db, 'conversations', existingId), {
          title: safeTitle,
          mode: safeMode,
          tone: safeTone,
          messages: boundedMessages,
          updatedAt: now
        });
        return existingId;
      }

      const ref = await addDoc(collection(db, 'conversations'), {
        ownerId: activeUser.uid,
        title: safeTitle,
        mode: safeMode,
        tone: safeTone,
        messages: boundedMessages,
        createdAt: now,
        updatedAt: now
      });
      setActiveConvId(ref.id);
      setActiveConvCreatedAt(now);
      return ref.id;
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          existingId ? `conversations/${existingId}` : 'conversations'
        );
      } catch {
        setErrorMsg('تعذر حفظ المحادثة مؤقتاً — جرب تضغط "حفظ" تاني.');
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
    setSavingNotice('تم الحفظ ✅');
    setTimeout(() => setSavingNotice(''), 2000);
  };

  const handleDeleteConversation = async (convId, e) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'conversations', convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setActiveConvCreatedAt(null);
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
    setActiveConvCreatedAt(null);
    setMessages([]);
    setAttachments([]);
    setWhiteboardLesson(null);
    setErrorMsg('');
    if (window.innerWidth <= 860) setSidebarOpen(false);
  };

  const openConversation = (conv) => {
    setActiveConvId(conv.id);
    setActiveConvCreatedAt(conv.createdAt || Date.now());
    setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    setMode(VALID_MODES.includes(conv.mode) ? conv.mode : 'general');
    setTone(conv.tone || 'egyptian');
    setErrorMsg('');
    if (window.innerWidth <= 860) setSidebarOpen(false);
  };

  const sendMessage = async (
    textOverride,
    modeOverride,
    autoVoiceNote = false,
    isLiveTurn = false,
    baseMessagesOverride = null
  ) => {
    const baseMessages = Array.isArray(baseMessagesOverride) ? baseMessagesOverride : messages;
    const rawText = (textOverride ?? input).trim();
    const screenFrame = captureScreenFrame();
    const outgoingAttachments = [
      ...attachments,
      ...(screenFrame ? [screenFrame] : [])
    ];

    if ((!rawText && outgoingAttachments.length === 0) || loading || streaming || mediaBusy) return;

    const activeMode = modeOverride || mode;

    // Strict intent separation: Video vs Image vs Game vs Normal Chat
    if (!isLiveTurn && outgoingAttachments.length === 0 && rawText) {
      const isTutorLesson =
        activeMode === 'tutor' && /(?:اشرح|شرح|درس|امتحان|سبورة)/i.test(rawText);
      const isVideoGamePhrase =
        /(?:لعبه|لعبة|العاب|ألعاب)\s*(?:فيديو|فديو)|(?:فيديو|فديو)\s*جيم|video\s*game/i.test(rawText);

      if (!isTutorLesson) {
        const wantsImage =
          /(?:ارسم|رسم|اصنع|صنع|اعمل|عمل|ولد|ولّد|توليد|صمم|سوي|عايز|ابني|هات|ابعت|انشئ|أنشئ|تخيل|generate|create|draw|make)\s*(?:لي|لى|لنا|لينا|ي|ى)?\s*(?:كمان\s+|دلوقتي\s+|بسرعة\s+)?(?:صوره|صورة|صور|لوحه|لوحة|بوستر|لوجو|شعار|خلفيه|خلفية|image|picture|photo|poster|logo|art)/i.test(rawText) ||
          /^(?:صوره|صورة|لوحه|لوحة|ارسم|رسم|لوجو|بوستر|خلفية|خلفيه|draw|image|photo)\b/i.test(rawText) ||
          /(?:صوره|صورة)\s*(?:بالذكاء|ذكاء\s*اصطناعي|ai|عن|ل|لـ)/i.test(rawText);

        if (wantsImage || activeMode === 'media') {
          if (Array.isArray(baseMessagesOverride)) setMessages(baseMessages);
          await handleGenerateAiImage(rawText);
          return;
        }

        // Follow-up modification right after a generated AI image or AI video (e.g. "خلي فيه راجل راكب فوقه")
        const looksLikeEditFollowUp =
          /^(?:خلي|خلّي|خليه|خليها|خليهم|ضيف|أضف|اضف|حط|حطلي|زود|زوّد|شيل|احذف|غيّر|غير|عدّل|عدل|بدّل|بدل|اعمله|اعملها|ارسم|كمان|مع|بس|خلى|make it|add|put|change|edit)/i.test(
            rawText
          ) && rawText.length <= 220;

        if (looksLikeEditFollowUp && baseMessages.length >= 2) {
          const lastBotMsg = [...baseMessages].reverse().find((m) => m.role === 'model');
          const lastUserMsg = [...baseMessages].reverse().find((m) => m.role === 'user');
          if (lastBotMsg?.generatedImageUrl || lastUserMsg?.text?.startsWith('🎨')) {
            const basePrompt = String(lastUserMsg?.text || '').replace(/^🎨\s*/, '').trim();
            await handleGenerateAiImage(`${basePrompt} — مع التعديل ده: ${rawText}`);
            return;
          }
          if (lastBotMsg?.generatedVideo || lastUserMsg?.text?.startsWith('🎬')) {
            const basePrompt = String(lastUserMsg?.text || '').replace(/^🎬\s*/, '').trim();
            await handleGenerateAiVideo(`${basePrompt} — مع التعديل ده: ${rawText}`);
            return;
          }
        }
      }
    }

    const text = rawText || 'شوف المرفق ده واشرحلي بالمصري.';
    if (modeOverride) {
      setMode(modeOverride);
      if (modeOverride === 'tutor') setShowWhiteboard(true);
    }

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
    const updatedMessages = [...baseMessages, userMsg];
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
          ? {
              kind: 'inline',
              mimeType: a.mimeType,
              data: a.data,
              name: a.name,
              isScreenFrame: Boolean(a.isScreenFrame)
            }
          : { kind: 'text', name: a.name, content: a.content }
      );

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: apiMessages,
          mode: activeMode,
          tone,
          voice: voiceNameRef.current,
          attachments: apiAttachments,
          liveVoice: Boolean(isLiveTurn || liveVoiceOpenRef.current)
        })
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok || !contentType.includes('text/event-stream')) {
        const data = await res.json().catch(() => ({}));
        if (data?.quota) applyQuotaUpdate(data.quota);
        if (data?.code === 'INSUFFICIENT_CREDITS') setShowPricing(true);
        if (data?.code === 'MISSING_API_KEY' || data?.code === 'INVALID_API_KEY') {
          setShowKeyModal(true);
        }
        setErrorMsg(data?.error || 'حصلت مشكلة أثناء التواصل مع شات إيجي.');
        setLoading(false);
        if (isLiveTurn) setLiveStatus('idle');
        return;
      }

      const botTimestamp = Date.now();
      setLoading(false);
      setStreaming(true);

      setMessages([...updatedMessages, { role: 'model', text: '', createdAt: botTimestamp }]);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let fullReply = '';
      let generatedImageUrl = null;
      let generatedVideo = null;

      const processLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        try {
          const evt = JSON.parse(payload);
          if (evt.generatedImageUrl) generatedImageUrl = evt.generatedImageUrl;
          if (evt.generatedVideo) generatedVideo = evt.generatedVideo;
          if (evt.replaceText) {
            fullReply = evt.replaceText;
            setMessages([
              ...updatedMessages,
              {
                role: 'model',
                text: fullReply,
                ...(generatedImageUrl ? { generatedImageUrl } : {}),
                ...(generatedVideo ? { generatedVideo } : {}),
                createdAt: botTimestamp
              }
            ]);
          } else if (evt.token || evt.generatedImageUrl || evt.generatedVideo) {
            if (evt.token) fullReply += evt.token;
            setMessages([
              ...updatedMessages,
              {
                role: 'model',
                text: fullReply,
                ...(generatedImageUrl ? { generatedImageUrl } : {}),
                ...(generatedVideo ? { generatedVideo } : {}),
                createdAt: botTimestamp
              }
            ]);
          }
          if (evt.quota) applyQuotaUpdate(evt.quota);
          if (evt.error) setErrorMsg(evt.error);
        } catch {
          // Ignore malformed SSE event
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }

      // Flush decoder & any remaining trailing SSE chunk
      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) {
        for (const rawLine of sseBuffer.split('\n')) {
          processLine(rawLine);
        }
      }

      const finalReply = fullReply.trim();
      setStreaming(false);

      if (finalReply || generatedImageUrl || generatedVideo) {
        const parsedLesson = finalReply ? extractWhiteboardLesson(finalReply) : null;
        if (parsedLesson) {
          setWhiteboardLesson(parsedLesson);
          setShowWhiteboard(true);
        }

        const finalMessages = [
          ...updatedMessages,
          {
            role: 'model',
            text: finalReply,
            ...(generatedImageUrl ? { generatedImageUrl } : {}),
            ...(generatedVideo ? { generatedVideo } : {}),
            createdAt: botTimestamp
          }
        ];
        setMessages(finalMessages);

        if (isLiveTurn && liveVoiceOpenRef.current) {
          setLiveTranscript(cleanTextForSpeech(finalReply));
          setLiveStatus('speaking');
          const audioUrl = await fetchHumanVoiceAudio(finalReply);
          if (audioUrl && liveVoiceOpenRef.current) {
            setMessages((prev) =>
              prev.map((m) =>
                m.createdAt === botTimestamp ? { ...m, audioUrl, autoPlayAudio: false } : m
              )
            );
            const audio = new Audio(audioUrl);
            liveAudioRef.current = audio;
            audio.onended = () => {
              if (liveVoiceOpenRef.current) startLiveListeningTurn();
            };
            audio.onerror = () => {
              if (liveVoiceOpenRef.current) setLiveStatus('idle');
            };
            audio.play().catch(() => {
              if (liveVoiceOpenRef.current) setLiveStatus('idle');
            });
          } else if (liveVoiceOpenRef.current) {
            setLiveStatus('idle');
          }
        } else if (
          autoPlayVoiceRef.current &&
          activeMode !== 'tutor' &&
          finalReply.length <= 450 &&
          !/سلايد|slide|محاضر|lecture|ملخص المنهج/i.test(finalReply)
        ) {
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
      if (isLiveTurn) setLiveStatus('idle');
    }
  };

  // Continue an interrupted / cut-off AI reply directly in-place from the last word
  const handleContinueReply = async (msgIdx) => {
    if (loading || streaming || mediaBusy) return;
    const targetMsg = messages[msgIdx];
    if (!targetMsg || targetMsg.role !== 'model') return;

    setErrorMsg('');
    setStreaming(true);

    const historySlice = messages.slice(0, msgIdx + 1);
    const apiMessages = [
      ...historySlice.map((m) => ({ role: m.role, text: m.text })),
      {
        role: 'user',
        text: 'كمّل الرد بتاعك بالظبط من آخر حرف وقفت عنده بدون ما تعيد الكلام اللي فات.'
      }
    ];

    const baseText = targetMsg.text || '';
    let appended = '';

    try {
      const headers = await buildApiHeaders(true);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: apiMessages,
          mode,
          tone,
          voice: voiceNameRef.current,
          attachments: [],
          liveVoice: false
        })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream')) {
        const data = await res.json().catch(() => ({}));
        if (data?.quota) applyQuotaUpdate(data.quota);
        if (data?.code === 'INSUFFICIENT_CREDITS') setShowPricing(true);
        setErrorMsg(data?.error || 'تعذر إكمال الرد دلوقتي، جرب "إعادة المحاولة".');
        setStreaming(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';

      const applyText = (combined) => {
        setMessages((prev) =>
          prev.map((m, i) => (i === msgIdx ? { ...m, text: combined } : m))
        );
      };

      const processLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        try {
          const evt = JSON.parse(payload);
          if (evt.replaceText) {
            appended = evt.replaceText;
            applyText(`${baseText}${baseText.endsWith(' ') || appended.startsWith(' ') ? '' : ' '}${appended}`);
          } else if (evt.token) {
            appended += evt.token;
            applyText(`${baseText}${appended}`);
          }
          if (evt.quota) applyQuotaUpdate(evt.quota);
          if (evt.error) setErrorMsg(evt.error);
        } catch {
          // Ignore malformed SSE event
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const rawLine of lines) processLine(rawLine);
      }

      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) {
        for (const rawLine of sseBuffer.split('\n')) processLine(rawLine);
      }

      setStreaming(false);
      const mergedText = `${baseText}${appended}`.trim();
      if (mergedText) {
        const parsedLesson = extractWhiteboardLesson(mergedText);
        if (parsedLesson) {
          setWhiteboardLesson(parsedLesson);
          setShowWhiteboard(true);
        }
        const nextAll = messages.map((m, i) => (i === msgIdx ? { ...m, text: mergedText } : m));
        setMessages(nextAll);
        if (auth.currentUser) {
          await persistConversation(nextAll, mode, tone, activeConvId, auth.currentUser);
        }
      }
    } catch {
      setErrorMsg('تعذر الاتصال أثناء إكمال الرد، جرب تاني.');
      setStreaming(false);
    }
  };

  // Retry / Regenerate from any model reply or failed last user message
  const handleRetryAt = async (msgIdx) => {
    if (loading || streaming || mediaBusy || messages.length === 0) return;
    const safeIdx = typeof msgIdx === 'number' ? msgIdx : messages.length - 1;
    const target = messages[safeIdx];
    if (!target) return;

    let userIdx = safeIdx;
    if (target.role === 'model') {
      userIdx = -1;
      for (let i = safeIdx - 1; i >= 0; i--) {
        if (messages[i]?.role === 'user') {
          userIdx = i;
          break;
        }
      }
    }
    if (userIdx < 0) return;

    const userMsg = messages[userIdx];
    const cleanPrompt = String(userMsg.text || '').replace(/^[🎨🎬]\s*/, '').trim();
    if (!cleanPrompt) return;

    const priorHistory = messages.slice(0, userIdx);
    setErrorMsg('');

    if (userMsg.text.startsWith('🎨')) {
      await handleGenerateAiImage(cleanPrompt, priorHistory);
      return;
    }
    if (userMsg.text.startsWith('🎬')) {
      await handleGenerateAiVideo(cleanPrompt, priorHistory);
      return;
    }

    await sendMessage(cleanPrompt, undefined, false, false, priorHistory);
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

  const currentModeLabel = MODES.find((m) => m.id === mode)?.label || 'شات إيجي العام';

  const composerElement = (
    <div className="composer-stack">
      {screenActive && (
        <div className="screen-preview-bar">
          <div className="screen-preview-info">
            <span className="screen-live-dot" />
            <video ref={screenVideoRef} className="screen-thumb" muted playsInline />
            <span className="screen-preview-text">مشاركة الشاشة شغالة — شات إيجي شايف شاشتك</span>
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

      {/* Live Voice, AI Image, Reels & Online Community right beside the composer! */}
      <div className="composer-quick-row">
        <button
          type="button"
          className="quick-pill online-pill"
          onClick={() => {
            setCommunityInitialSection('public');
            setShowCommunityChat(true);
          }}
          title="ادخل شات المجتمع أونلاين، الغرف الصوتية، المجموعات، والريلز"
        >
          <Users size={14} />
          شات أونلاين 🌍
        </button>

        <button
          type="button"
          className="quick-pill reels-pill"
          onClick={() => {
            setCommunityInitialSection('reels');
            setShowCommunityChat(true);
          }}
          title="اتفرج وانشر ريلز شات إيجي"
        >
          <Film size={14} />
          ريلز 🎬
        </button>

        <button
          type="button"
          className="quick-pill active"
          onClick={openLiveVoice}
          title="محادثة لايف فويس مباشرة"
        >
          <Radio size={14} />
          لايف فويس
        </button>

        <button
          type="button"
          className="quick-pill"
          onClick={handleGenerateAiImage}
          disabled={Boolean(mediaBusy) || loading || streaming}
          title="توليد صورة بالذكاء الاصطناعي من النص المكتوب (25 كريدت)"
        >
          <ImageIcon size={14} />
          {mediaBusy === 'image' ? 'جاري الرسم...' : 'صورة AI'}
        </button>
      </div>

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
            title="إرفاق صورة أو مستند"
            aria-label="إرفاق صورة أو مستند"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || streaming}
          >
            <Paperclip size={18} />
          </button>

          <button
            type="button"
            className={`tool-btn ${screenActive ? 'active' : ''}`}
            title={screenActive ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة + لايف فويس'}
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
          placeholder={
            isListening
              ? 'اتكلم دلوقتي، شات إيجي سامعك...'
              : 'اسأل شات إيجي أو اكتب وصف صورة أو لعبة 2D/3D...'
          }
          disabled={loading || streaming || Boolean(mediaBusy)}
        />

        <button
          type="submit"
          className="send-btn"
          disabled={
            loading ||
            streaming ||
            Boolean(mediaBusy) ||
            (!input.trim() && attachments.length === 0 && !screenActive)
          }
          aria-label="إرسال"
        >
          <ArrowUp size={19} />
        </button>
      </form>
    </div>
  );

  const isApkAuthBridge =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('apk_auth') === '1';

  if (isApkAuthBridge) {
    return (
      <div className="app-shell">
        <Background3D />
        <div className="auth-gate-screen">
          <div className="auth-gate-card">
            <div className="hero-emblem">
              <ChatEgyEmblem size={32} />
            </div>
            <h2>تسجيل الدخول لتطبيق ChatEGY 🔺</h2>
            <p>
              اضغط الزرار تحت، اختار حساب Google بتاعك، وهيرجّعك تلقائياً جوه تطبيق ChatEGY على موبايلك في ثانية!
            </p>
            {errorMsg && (
              <div className="banner error" role="alert" style={{ width: '100%', margin: 0 }}>
                <span>{errorMsg}</span>
              </div>
            )}
            <button
              type="button"
              className="google-gate-btn"
              onClick={async () => {
                setErrorMsg('');
                try {
                  await signInForApkBridge();
                } catch (e) {
                  setErrorMsg(e?.message || 'حصلت مشكلة أثناء تسجيل الدخول، جرب تاني.');
                }
              }}
            >
              <LogIn size={19} />
              اختار حساب Google وارجع للتطبيق
            </button>
          </div>
        </div>
      </div>
    );
  }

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

  if (!user && !guestMode) {
    return (
      <div className="app-shell">
        <Background3D />
        <div className="auth-gate-screen">
          <div className="auth-gate-card">
            <div className="hero-emblem">
              <ChatEgyEmblem size={32} />
            </div>
            <h2>أهلاً بيك في شات إيجي</h2>
            <p>
              أول ذكاء اصطناعي مصري — ريكوردات ولايف فويس، ريلز ومكالمات فيديو، غرف مذاكرة وامتحانات MCQ تفاعلية، 20 غرفة جيمنج، صانع ألعاب 2D/3D، وصور AI!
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
              تسجيل الدخول بحساب Google
            </button>

            <a href="/download.html" className="download-gate-btn">
              <Download size={18} />
              تحميل تطبيق ChatEGY (ويندوز • أندرويد • آيفون)
            </a>

            <button
              type="button"
              className="guest-gate-btn"
              onClick={() => {
                setErrorMsg('');
                setGuestMode(true);
              }}
            >
              <UserRound size={17} />
              الدخول كزائر (Guest — 100 كريدت مجاناً)
            </button>

            {installPrompt && (
              <button type="button" className="install-btn" onClick={handleInstallApp}>
                <Download size={16} />
                تثبيت فوري على جهازك
              </button>
            )}

            <div className="auth-gate-foot">
              تطوير كريم محمد • رصيد كريدت يومي مجاني وباقات تبدأ من 100 ج.م حتى غير محدود مدى الحياة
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
            <button
              type="button"
              className={`voice-settings-toggle ${modesOpen ? 'open' : ''}`}
              onClick={() => setModesOpen((v) => !v)}
              aria-expanded={modesOpen}
            >
              <span className="voice-settings-title">
                <Sparkles size={15} />
                أوضاع شات إيجي
              </span>
              <ChevronDown
                size={15}
                className={`voice-settings-chevron ${modesOpen ? 'open' : ''}`}
              />
            </button>

            {modesOpen && (
              <div className="voice-settings-panel">
                {MODES.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`sidebar-mode-btn ${mode === m.id ? 'active' : ''}`}
                      onClick={() => {
                        setMode(m.id);
                        setModesOpen(false);
                        if (m.id === 'tutor') setShowWhiteboard(true);
                        if (window.innerWidth <= 860) setSidebarOpen(false);
                      }}
                    >
                      <Icon size={16} />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="sidebar-group">
            <div className="sidebar-label">المحادثات المحفوظة</div>
            {!user ? (
              <div className="conv-empty">أنت داخل كزائر — سجّل دخولك بـ Google لحفظ محادثاتك.</div>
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

          <div className="quota-card">
            <div className="quota-row">
              <span>{quota.isUnlimited ? (quota.vipLabel || 'حساب المطوّر') : 'رصيد الكريدت'}</span>
              <strong>
                {quota.isUnlimited ? 'غير محدود ∞' : `${quota.credits.toLocaleString()} كريدت`}
              </strong>
            </div>
            <div className="quota-bar">
              <div
                className="quota-fill"
                style={{
                  width: quota.isUnlimited
                    ? '100%'
                    : `${Math.max(4, Math.min(100, (quota.credits / Math.max(100, quota.dailyFreeLimit)) * 100))}%`
                }}
              />
            </div>
          </div>

          <div className="mobile-quota-actions">
            <button
              type="button"
              className="dock-action-btn"
              onClick={() => {
                setShowRewardAd(true);
                setSidebarOpen(false);
              }}
            >
              <Tv size={15} />
              <span>شاهد فيديو (+10 كريدت)</span>
            </button>
            <button
              type="button"
              className="dock-action-btn"
              onClick={() => {
                setShowPricing(true);
                setSidebarOpen(false);
              }}
            >
              <Coins size={15} />
              <span>{isOwner ? 'الشحن ولوحة المطوّر' : 'شحن كريدت (من 10 ج.م)'}</span>
            </button>
            <button
              type="button"
              className="dock-action-btn donor-cta-btn"
              onClick={() => {
                setShowDonations(true);
                setSidebarOpen(false);
              }}
            >
              <Heart size={15} />
              <span>تبرعات ولوحة الشرف 🏆</span>
            </button>
            <button
              type="button"
              className="dock-action-btn"
              onClick={() => {
                setShowSupport(true);
                setSidebarOpen(false);
              }}
            >
              <Headphones size={15} />
              <span>{isOwner ? 'الدعم وشكاوى الناس 🎧' : 'الدعم الفني 🎧'}</span>
            </button>
            {user && (
              <button
                type="button"
                className="dock-action-btn"
                onClick={() => {
                  setShowMyProfile(true);
                  setSidebarOpen(false);
                }}
              >
                <UserRound size={15} />
                <span>حسابي وبروفايلي 👤</span>
              </button>
            )}
            <button
              type="button"
              className="dock-action-btn"
              onClick={() => {
                toggleOrientationMode();
                setSidebarOpen(false);
              }}
            >
              <Smartphone size={15} />
              <span>{orientationMode === 'landscape' ? 'تبديل للوضع الطولي 📱' : 'تبديل للوضع العرضي 📱'}</span>
            </button>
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
            <div className="account-switcher-wrap">
              {accountSwitcherOpen && (
                <div className="account-switcher-popover">
                  <div className="account-switcher-title">تبديل الحساب بسرعة (من غير خروج) 🔄</div>
                  {savedAccounts.map((acc) => {
                    const isCurrent = acc.uid === user.uid || acc.email === user.email;
                    return (
                      <button
                        key={acc.uid || acc.email}
                        type="button"
                        className={`account-switcher-item ${isCurrent ? 'current' : ''}`}
                        onClick={() => {
                          if (isCurrent) {
                            setAccountSwitcherOpen(false);
                          } else {
                            handleGoogleSignIn(acc.email);
                          }
                        }}
                      >
                        {acc.photoURL ? (
                          <img src={acc.photoURL} alt="" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="user-avatar" style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#10b981', color: '#05131c', fontWeight: 800, fontSize: '0.75rem' }}>
                            {String(acc.displayName || 'م').slice(0, 1)}
                          </div>
                        )}
                        <div className="user-info" style={{ minWidth: 0 }}>
                          <div className="user-name" style={{ fontSize: '0.78rem' }}>
                            {acc.displayName} {isCurrent ? '✓' : ''}
                          </div>
                          <div className="user-email" style={{ fontSize: '0.68rem' }}>
                            {acc.email}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="account-switcher-add"
                    onClick={() => handleGoogleSignIn('')}
                  >
                    <LogIn size={13} />
                    إضافة أو تبديل لحساب Google آخر
                  </button>
                </div>
              )}

              <div className="user-card">
                {user.photoURL && (
                  <img className="user-avatar" src={user.photoURL} alt={user.displayName || 'User'} />
                )}
                <div className="user-info" style={{ cursor: 'pointer' }} onClick={() => setAccountSwitcherOpen((v) => !v)} title="اضغط لتبديل الحساب بسرعة">
                  <div className="user-name">{user.displayName || 'مستخدم ChatEGY'}</div>
                  <div className="user-email">{user.email}</div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  title="تبديل الحساب بسرعة بدون خروج"
                  onClick={() => setAccountSwitcherOpen((v) => !v)}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="تسجيل الخروج"
                  onClick={() => {
                    setAccountSwitcherOpen(false);
                    signOutUser();
                  }}
                >
                  <LogOut size={16} />
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="footer-btn" onClick={handleGoogleSignIn}>
              <LogIn size={16} />
              تسجيل الدخول بـ Google
            </button>
          )}

          <a href="/download.html" className="download-gate-btn sidebar-download-link">
            <Download size={15} />
            تحميل التطبيق (ويندوز • أندرويد • آيفون)
          </a>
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
              className="voice-toggle active"
              onClick={() => setShowPricing(true)}
              title="رصيد الكريدت والباقات"
            >
              <Coins size={15} />
              {quota.isUnlimited ? '∞' : `${quota.credits} كريدت`}
            </button>

            {messages.length > 0 && (
              <button type="button" className="save-chip" onClick={handleSaveClick}>
                <Save size={15} />
                {savingNotice || (user ? 'حفظ' : 'حفظ')}
              </button>
            )}

            <div className="header-voice-wrap">
              <button
                type="button"
                className={`header-voice-btn ${voiceSettingsOpen ? 'open' : ''}`}
                onClick={() => setVoiceSettingsOpen((v) => !v)}
                aria-expanded={voiceSettingsOpen}
                title="إعدادات الصوت واللهجة"
              >
                <SlidersHorizontal size={15} />
                <span>إعدادات الصوت</span>
                <ChevronDown
                  size={14}
                  className={`voice-settings-chevron ${voiceSettingsOpen ? 'open' : ''}`}
                />
              </button>

              {voiceSettingsOpen && (
                <div className="header-voice-popover">
                  <div className="voice-settings-field">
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

                  <div className="voice-settings-field">
                    <div className="sidebar-label">الشخص اللي بيتكلم</div>
                    <select
                      className="sidebar-tone-select"
                      value={voiceName}
                      onChange={(e) => setVoiceName(e.target.value)}
                      aria-label="الشخص اللي بيتكلم"
                    >
                      {VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className={`sidebar-mode-btn ${autoPlayVoice ? 'active' : ''}`}
                    onClick={() => setAutoPlayVoice((v) => !v)}
                    title="تشغيل الريكورد تلقائياً أول ما يتحمل أو الانتظار لحد ما تدوس تشغيل"
                  >
                    {autoPlayVoice ? <Volume2 size={15} /> : <VolumeX size={15} />}
                    {autoPlayVoice ? 'تشغيل الريكورد تلقائياً: شغال' : 'تشغيل الريكورد تلقائياً: مقفول'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {errorMsg && (
          <div className="banner error" role="alert">
            <span>{errorMsg}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {messages.length > 0 && !loading && !streaming && !mediaBusy && (
                <button
                  type="button"
                  onClick={() => handleRetryAt(messages.length - 1)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <RotateCcw size={13} />
                  إعادة المحاولة
                </button>
              )}
              {authFallbackUrl && (
                <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                  Open in Browser to Sign In
                </a>
              )}
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          <section className="empty-stage cyber-home-stage">
            <HomeDashboard
              user={user}
              isOwner={isOwner}
              counts={unreadCounts}
              composerElement={composerElement}
              onOpenCommunity={(sec) => {
                setCommunityInitialSection(sec || 'lobby');
                setShowCommunityChat(true);
              }}
              onOpenProfile={() => setShowMyProfile(true)}
              onOpenSupport={() => setShowSupport(true)}
              onOpenPricing={() => setShowPricing(true)}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenLiveVoice={openLiveVoice}
              onSignIn={handleGoogleSignIn}
            />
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

                        {parseMessageBlocks(msg.text, isLastStreaming).map((part, pIdx, arr) => {
                          if (part.type === 'game') {
                            return <GameSandbox key={pIdx} htmlCode={part.content} />;
                          }
                          if (part.type === 'game_building') {
                            return (
                              <div key={pIdx} className="game-building-card">
                                <Gamepad2 size={19} />
                                جاري بناء وتجهيز لعبتك التفاعلية عشان تلعبها جوه الشات فوراً...
                              </div>
                            );
                          }
                          if (part.type === 'wb_building') {
                            return null;
                          }
                          if (part.type === 'whiteboard') {
                            return null;
                          }
                          if (part.type === 'code') {
                            if (/^(?:mcq|quiz)$/i.test(part.lang || '')) {
                              const segs = parseMessageSegments(`\`\`\`mcq\n${part.content}\n\`\`\``);
                              const mcqSeg = segs.find((s) => s.type === 'mcq');
                              if (mcqSeg) {
                                return <InteractiveMcqCard key={pIdx} quiz={mcqSeg.data} />;
                              }
                            }
                            return <CodeBlock key={pIdx} lang={part.lang} content={part.content} />;
                          }
                          return (
                            <p key={pIdx} className="msg-paragraph">
                              {part.content}
                              {isLastStreaming && pIdx === arr.length - 1 && (
                                <span className="stream-cursor" />
                              )}
                            </p>
                          );
                        })}
                        {isLastStreaming && msg.text.length === 0 && (
                          <span className="stream-cursor" />
                        )}

                        {msg.generatedImageUrl && (
                          <div className="media-card">
                            <div className="media-card-head">
                              <span>
                                <ImageIcon size={15} /> صورة AI — شات إيجي
                              </span>
                              <a
                                href={msg.generatedImageUrl}
                                download="chategy-ai-image.png"
                                className="game-btn"
                              >
                                <Download size={14} /> تحميل
                              </a>
                            </div>
                            <img src={msg.generatedImageUrl} alt="AI Generated" className="media-img" />
                          </div>
                        )}

                        {msg.generatedVideo && <VideoPlayerCard videoData={msg.generatedVideo} />}

                        {msg.audioLoading && (
                          <div className="vn-loading">
                            <Mic size={14} />
                            جاري تجهيز الريكورد...
                          </div>
                        )}

                        {msg.audioUrl && (
                          <VoiceNotePlayer src={msg.audioUrl} autoPlay={Boolean(msg.autoPlayAudio)} />
                        )}

                        {!isLastStreaming && msg.text && (
                          <div className="msg-actions">
                            <button
                              type="button"
                              className={`msg-action-btn ${
                                copiedMsgKey === `${msg.createdAt}-${idx}` ? 'copied' : ''
                              }`}
                              onClick={() => handleCopyMessage(msg.text, `${msg.createdAt}-${idx}`)}
                              aria-label="نسخ الرسالة"
                              title="نسخ الرسالة"
                            >
                              {copiedMsgKey === `${msg.createdAt}-${idx}` ? (
                                <>
                                  <Check size={13} />
                                  تم النسخ
                                </>
                              ) : (
                                <>
                                  <Copy size={13} />
                                  نسخ
                                </>
                              )}
                            </button>

                            {msg.role === 'model' && !msg.generatedImageUrl && !msg.generatedVideo && (
                              <button
                                type="button"
                                className="msg-action-btn"
                                disabled={loading || streaming || Boolean(mediaBusy)}
                                onClick={() => handleContinueReply(idx)}
                                title="كمّل الرد لو وقف قبل ما يخلص"
                              >
                                <FastForward size={13} />
                                أكمل الرد
                              </button>
                            )}

                            {(msg.role === 'model' || idx === messages.length - 1) && (
                              <button
                                type="button"
                                className="msg-action-btn"
                                disabled={loading || streaming || Boolean(mediaBusy)}
                                onClick={() => handleRetryAt(idx)}
                                title="إعادة المحاولة وتوليد رد جديد"
                              >
                                <RotateCcw size={13} />
                                إعادة المحاولة
                              </button>
                            )}

                            {msg.role === 'model' && !msg.audioUrl && !msg.audioLoading && (
                              <button
                                type="button"
                                className="msg-action-btn"
                                onClick={() => generateVoiceNote(msg.text, msg.createdAt, true)}
                              >
                                <Mic size={13} />
                                ريكورد صوتي
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {(loading || mediaBusy) && (
                  <div className="msg-row model">
                    <div className="msg-bubble">
                      {mediaBusy === 'image' ? (
                        <div className="vn-loading" style={{ marginTop: 0 }}>
                          <ImageIcon size={15} /> جاري رسم صورتك بالذكاء الاصطناعي...
                        </div>
                      ) : mediaBusy === 'video' ? (
                        <div className="vn-loading" style={{ marginTop: 0 }}>
                          <Film size={15} /> جاري إخراج وتجهيز الفيديو بالذكاء الاصطناعي...
                        </div>
                      ) : (
                        <div className="typing-dots" aria-label="شات إيجي بيفكر">
                          <span />
                          <span />
                          <span />
                        </div>
                      )}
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

        <nav className="bottom-quick-dock" aria-label="اختصارات سريعة">
          <button
            type="button"
            className="dock-action-btn"
            onClick={() => setShowRewardAd(true)}
          >
            <Tv size={15} />
            <span>شاهد فيديو (+10 كريدت)</span>
          </button>
          <button
            type="button"
            className="dock-action-btn"
            onClick={() => setShowPricing(true)}
          >
            <Coins size={15} />
            <span>{isOwner ? 'الشحن ولوحة المطوّر' : 'شحن كريدت (من 10 ج.م)'}</span>
          </button>
          <button
            type="button"
            className="dock-action-btn community-cta-btn"
            onClick={() => setShowCommunityChat(true)}
          >
            <Users size={15} />
            <span>شات المجتمع أونلاين 🌍</span>
          </button>
          <button
            type="button"
            className="dock-action-btn donor-cta-btn"
            onClick={() => setShowDonations(true)}
          >
            <Heart size={15} />
            <span>تبرعات ولوحة الشرف 🏆</span>
          </button>
          <button
            type="button"
            className="dock-action-btn"
            onClick={() => setShowSupport(true)}
          >
            <Headphones size={15} />
            <span>{isOwner ? 'الدعم 🎧' : 'الدعم 🎧'}</span>
          </button>
          {user && (
            <button
              type="button"
              className="dock-action-btn"
              onClick={() => setShowMyProfile(true)}
            >
              <UserRound size={15} />
              <span>حسابي 👤</span>
            </button>
          )}
        </nav>
      </main>

      {liveVoiceOpen && (
        <div className="live-voice-overlay" role="dialog" aria-label="لايف فويس شات إيجي">
          <div className="live-top-bar">
            <div className="live-badge">
              <Radio size={15} />
              لايف فويس {screenActive ? '• شايف شاشتك' : ''}
            </div>

            <select
              className="sidebar-tone-select"
              style={{ width: 'auto', minWidth: 170 }}
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              aria-label="اختار صوت الشخصية"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="live-center">
            <button
              type="button"
              onClick={interruptLiveVoice}
              title={liveStatus === 'speaking' ? 'اضغط لمقاطعة الكلام' : 'الميكروفون شغال تلقائياً'}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              <div
                className={`live-orb ${
                  liveStatus === 'listening'
                    ? 'listening'
                    : liveStatus === 'speaking'
                      ? 'speaking'
                      : ''
                }`}
              >
                <ChatEgyEmblem size={54} />
              </div>
            </button>

            <div className="live-status-text">
              {liveMuted
                ? 'الميكروفون مكتوم — اضغط "فتح المايك"'
                : liveStatus === 'thinking'
                  ? 'شات إيجي بيرد عليك دلوقتي...'
                  : liveStatus === 'speaking'
                    ? 'شات إيجي بيتكلم معاك... (اضغط الدائرة للمقاطعة)'
                    : 'اتكلم على طول تلقائياً — شات إيجي سامعك 🎙️'}
            </div>

            <div className="live-transcript">{liveTranscript}</div>
          </div>

          <div className="live-controls">
            <button
              type="button"
              className={`live-ctrl-btn ${liveMuted ? '' : 'primary'}`}
              onClick={toggleLiveMute}
            >
              {liveMuted ? <MicOff size={17} /> : <Mic size={17} />}
              {liveMuted ? 'فتح المايك' : 'المايك شغال تلقائي'}
            </button>

            <button type="button" className="live-ctrl-btn" onClick={toggleScreenShare}>
              {screenActive ? <MonitorOff size={17} /> : <Monitor size={17} />}
              {screenActive ? 'إيقاف الشاشة' : 'مشاركة الشاشة'}
            </button>

            <button type="button" className="live-ctrl-btn danger" onClick={stopLiveVoice}>
              <PhoneOff size={17} />
              إنهاء المكالمة
            </button>
          </div>
        </div>
      )}

      {showPricing && (
        <PricingModal
          user={user}
          isOwner={isOwner}
          quota={quota}
          buildApiHeaders={buildApiHeaders}
          onClose={() => setShowPricing(false)}
          onRefreshQuota={refreshQuota}
          onQuotaUpdate={applyQuotaUpdate}
          onOpenRewardAd={() => setShowRewardAd(true)}
          onOpenDonations={() => setShowDonations(true)}
        />
      )}

      {showDonations && (
        <DonationsModal
          user={user}
          isOwner={isOwner}
          buildApiHeaders={buildApiHeaders}
          onClose={() => setShowDonations(false)}
        />
      )}

      {showSupport && (
        <SupportModal
          user={user}
          isOwner={isOwner}
          onSignIn={handleGoogleSignIn}
          onClose={() => setShowSupport(false)}
        />
      )}

      {showMyProfile && user && (
        <ProfileModal
          user={user}
          isOwner={isOwner}
          targetUid={user.uid}
          fallbackName={user.displayName || 'حسابي'}
          fallbackPhoto={user.photoURL || ''}
          quota={quota}
          unreadCount={unreadCounts.totalUnread}
          onClose={() => setShowMyProfile(false)}
          onOpenPricing={() => setShowPricing(true)}
          onOpenSupport={() => setShowSupport(true)}
          onOpenCommunity={(sec) => {
            setCommunityInitialSection(sec || 'lobby');
            setShowCommunityChat(true);
          }}
          onSignOut={() => signOutUser()}
          onOpenReelsUpload={() => {
            setCommunityInitialSection('reels');
            setShowCommunityChat(true);
          }}
        />
      )}

      {showCommunityChat && (
        <CommunityChatModal
          user={user}
          isOwner={isOwner}
          buildApiHeaders={buildApiHeaders}
          initialSection={communityInitialSection}
          onSignIn={handleGoogleSignIn}
          onClose={() => setShowCommunityChat(false)}
        />
      )}

      {showRewardAd && (
        <RewardAdModal
          buildApiHeaders={buildApiHeaders}
          onRewardClaimed={(nextQuota) => {
            if (nextQuota) setQuota((prev) => ({ ...prev, ...nextQuota }));
            else refreshQuota();
          }}
          onClose={() => setShowRewardAd(false)}
        />
      )}

      {exitToastVisible && (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 99999,
            background: 'rgba(15, 23, 42, 0.94)',
            color: '#fff',
            border: '1px solid rgba(52, 211, 153, 0.5)',
            borderRadius: 999,
            padding: '10px 20px',
            fontSize: 13.5,
            fontWeight: 700,
            boxShadow: '0 8px 28px rgba(0,0,0,0.45)',
            whiteSpace: 'nowrap',
            pointerEvents: 'none'
          }}
        >
          اضغط رجوع مرة تانية للخروج من التطبيق ↩️
        </div>
      )}

      {showKeyModal && !hasServerKey && (
        <div className="modal-backdrop" onClick={() => setShowKeyModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={saveKeyFromModal}>
            <h3>تفعيل محرك شات إيجي</h3>
            <p>أدخل مفتاح التشغيل الخاص بيك عشان تبدأ المحادثة مباشرة.</p>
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
