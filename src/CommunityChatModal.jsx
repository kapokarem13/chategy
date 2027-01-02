import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Crown,
  Film,
  Gamepad2,
  Globe,
  Headphones,
  LogIn,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Music,
  Paperclip,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Send,
  Shuffle,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  VideoOff,
  VolumeX,
  X
} from 'lucide-react';
import { db } from './firebase';
import ChatGamesPanel from './ChatGamesPanel.jsx';
import VoiceRoomsPanel, { VOICE_ROOMS } from './VoiceRoomsPanel.jsx';
import GroupChatPanel from './GroupChatPanel.jsx';
import ReelsPanel from './ReelsPanel.jsx';
import GamingHubPanel from './GamingHubPanel.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import WatchReelsTogether from './WatchReelsTogether.jsx';
import ProfileModal from './ProfileModal.jsx';
import { InteractiveMcqCard, parseMessageSegments } from './InteractiveMcq.jsx';
import { formatUnreadBadge, loadLastSeenMap, saveLastSeenTimestamp } from './unreadTracker.js';
import { useProfileAvatars } from './useProfileAvatars.js';

const GAMING_ROOMS = [
  { id: 'gta5', label: '🚗 GTA 5' },
  { id: 'fortnite', label: '🪂 فورتنايت' },
  { id: 'pubg', label: '🔫 ببجي موبايل' },
  { id: 'fifa', label: '⚽ فيفا / FC 25' },
  { id: 'efootball', label: '🏟️ إيفوتبول' },
  { id: 'rocket', label: '🚀 روكيت ليج' },
  { id: 'roblox', label: '🧱 روبلوكس' },
  { id: 'valorant', label: '🎯 فالورانت' },
  { id: 'cod', label: '💣 كول أوف ديوتي' },
  { id: 'freefire', label: '🔥 فري فاير' },
  { id: 'minecraft', label: '⛏️ ماينكرافت' },
  { id: 'lol', label: '⚔️ ليج أوف ليجندز' },
  { id: 'cs2', label: '🔫 CS2 كاونتر سترايك' },
  { id: 'apex', label: '🦾 أبيكس ليجندز' },
  { id: 'brawlstars', label: '⭐ براول ستارز' },
  { id: 'clashroyale', label: '👑 كلاش رويال' },
  { id: 'amongus', label: '🛸 أمونج أص' },
  { id: 'pes', label: '⚽ بيس PES' },
  { id: 'needforspeed', label: '🏎️ نيد فور سبيد' },
  { id: 'wwe', label: '🤼 WWE مصارعة' }
];

const RTC_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    { urls: 'stun:stun.relay.metered.ca:80' },
    {
      urls: [
        'turn:global.relay.metered.ca:80',
        'turn:global.relay.metered.ca:80?transport=tcp',
        'turn:global.relay.metered.ca:443',
        'turns:global.relay.metered.ca:443?transport=tcp'
      ],
      username: 'e8dd65b92aad12a21b9d25c1',
      credential: '86862a1d327e6879'
    }
  ],
  iceCandidatePoolSize: 4
};

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function formatDuration(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function CommunityChatModal({
  user,
  isOwner,
  onSignIn,
  onClose,
  buildApiHeaders,
  initialSection = 'public'
}) {
  // Top-level mode: 'public' | 'reels' | 'groups' | 'voice' | 'friends' | 'match' | 'gaming' | 'study'
  const [section, setSection] = useState(
    initialSection && initialSection !== 'lobby' ? initialSection : 'public'
  );
  const [gamingRoom, setGamingRoom] = useState('gta5');
  const [gamingHubOpen, setGamingHubOpen] = useState(initialSection === 'gaming');
  const [voiceRoom, setVoiceRoom] = useState('lounge');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(initialSection === 'lobby');
  const [friendWatchPartyOpen, setFriendWatchPartyOpen] = useState(false);

  const [viewingProfile, setViewingProfile] = useState(null); // { uid, name, photo }
  const [friendLastMsgs, setFriendLastMsgs] = useState({}); // chatId -> { text, senderId, senderName, createdAt }
  const [sectionResetKey, setSectionResetKey] = useState(0);
  const [waitingMatchCount, setWaitingMatchCount] = useState(0);

  const openSection = (nextSection, opts = {}) => {
    if (section === 'match' && nextSection !== 'match' && user) {
      deleteDoc(doc(db, 'matchQueue', user.uid)).catch(() => {});
      if (matchStatus === 'searching') setMatchStatus('idle');
    }
    setSection(nextSection);
    setFriendWatchPartyOpen(false);
    setGamesOpen(false);
    setViewingProfile(null);
    if (opts.gamingRoom) {
      setGamingRoom(opts.gamingRoom);
      setGamingHubOpen(false);
    } else if (nextSection === 'gaming') {
      setGamingHubOpen(true);
    } else {
      setGamingHubOpen(false);
    }
    if (opts.voiceRoom) setVoiceRoom(opts.voiceRoom);
    if (opts.friendChatId) setActiveFriendChatId(opts.friendChatId);
    else setActiveFriendChatId('');
    setSectionResetKey((k) => k + 1);
    setMobileMenuOpen(false);
  };

  // Public & gaming messages (single query, client-filtered -> zero composite index!)
  const [allPublicMessages, setAllPublicMessages] = useState([]);

  // 1v1 Matchmaking state
  const [matchStatus, setMatchStatus] = useState('idle'); // 'idle' | 'searching' | 'matched'
  const [activeMatchId, setActiveMatchId] = useState('');
  const [partnerUid, setPartnerUid] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [privateMessages, setPrivateMessages] = useState([]);
  const queueUnsubRef = useRef(null);

  // Friends state
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [sentRequestUids, setSentRequestUids] = useState({});
  const [friendChats, setFriendChats] = useState([]);
  const [activeFriendChatId, setActiveFriendChatId] = useState('');
  const [friendMessages, setFriendMessages] = useState([]);
  const [friendNotice, setFriendNotice] = useState('');

  // Shared WebRTC Voice Call state (works in BOTH Friends Chat AND 1v1 Matchmaking!)
  const [callDoc, setCallDoc] = useState(null);
  const [callState, setCallState] = useState('idle'); // 'idle' | 'calling' | 'ringing_in' | 'connected'
  const [rtcIceState, setRtcIceState] = useState(''); // '' | 'connecting' | 'connected' | 'failed'
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [isCallSharingScreen, setIsCallSharingScreen] = useState(false);
  const [localCallScreenStream, setLocalCallScreenStream] = useState(null);
  const [remoteCallScreenStream, setRemoteCallScreenStream] = useState(null);
  const callStateRef = useRef('idle');
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const callVideoSenderRef = useRef(null);
  const callScreenStreamRef = useRef(null);
  const remoteCallVideoRef = useRef(null);
  const localCallVideoRef = useRef(null);
  const iceUnsubsRef = useRef([]);
  const remoteDescSetRef = useRef(false);
  const pendingIceRef = useRef([]);

  const updateCallState = (next) => {
    callStateRef.current = next;
    setCallState(next);
  };

  // Shared composer & AI summon state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isCallCameraOn, setIsCallCameraOn] = useState(false);
  const callCamStreamRef = useRef(null);
  const [friendStudyAtts, setFriendStudyAtts] = useState([]);
  const friendStudyInputRef = useRef(null);
  const bottomRef = useRef(null);

  const activePublicRoom = section === 'gaming' ? gamingRoom : 'general';

  const activeFriendChat = useMemo(
    () => friendChats.find((c) => c.id === activeFriendChatId) || null,
    [friendChats, activeFriendChatId]
  );

  const activeFriendName = useMemo(() => {
    if (!activeFriendChat || !user) return '';
    const otherId = activeFriendChat.participantIds?.find((id) => id !== user.uid);
    return activeFriendChat.participantNames?.[otherId] || 'صديق';
  }, [activeFriendChat, user]);

  const [lastSeenMap, setLastSeenMap] = useState(() => loadLastSeenMap());
  const [friendRecentMsgs, setFriendRecentMsgs] = useState({}); // chatId -> [{ senderId, createdAt }]
  const sessionStartRef = useRef(Date.now());

  const markRoomSeen = (roomKey, ts = Date.now()) => {
    if (!roomKey) return;
    saveLastSeenTimestamp(roomKey, ts);
    setLastSeenMap((prev) => {
      const cur = Number(prev[roomKey] || 0);
      if (ts <= cur) return prev;
      return { ...prev, [roomKey]: ts };
    });
  };

  // Live last-message preview + unread counter for every friend in the Friends Inbox!
  useEffect(() => {
    if (!user || friendChats.length === 0) {
      setFriendLastMsgs({});
      setFriendRecentMsgs({});
      return undefined;
    }
    const unsubs = friendChats.slice(0, 20).map((fc) => {
      const q = query(
        collection(db, 'friendChats', fc.id, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(25)
      );
      return onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs.map((d) => d.data());
          const doc0 = docs[0];
          if (doc0) {
            setFriendLastMsgs((prev) => ({
              ...prev,
              [fc.id]: {
                text: String(doc0.text || ''),
                senderId: doc0.senderId || '',
                senderName: doc0.senderName || '',
                createdAt: doc0.createdAt || 0
              }
            }));
          }
          setFriendRecentMsgs((prev) => ({
            ...prev,
            [fc.id]: docs.map((d) => ({
              senderId: d.senderId || '',
              createdAt: Number(d.createdAt || 0)
            }))
          }));
        },
        () => {}
      );
    });
    return () => unsubs.forEach((u) => u());
  }, [user, friendChats]);

  // Automatically clear unread count the instant the user is viewing a room or friend chat (WhatsApp style)!
  useEffect(() => {
    if (!user || mobileMenuOpen) return;
    if (section === 'public') {
      const latestPub = allPublicMessages.reduce((mx, m) => {
        const r = String(m.room || 'general');
        return r === 'general' || r === 'public' ? Math.max(mx, Number(m.createdAt || 0)) : mx;
      }, 0);
      markRoomSeen('public', Math.max(Date.now(), latestPub + 1));
    } else if (section === 'gaming' && !gamingHubOpen && gamingRoom) {
      const latestG = allPublicMessages.reduce((mx, m) => {
        const r = String(m.room || '');
        return r === gamingRoom || r === `gaming:${gamingRoom}` ? Math.max(mx, Number(m.createdAt || 0)) : mx;
      }, 0);
      markRoomSeen(`gaming:${gamingRoom}`, Math.max(Date.now(), latestG + 1));
    } else if (section === 'friends' && activeFriendChatId) {
      const list = friendRecentMsgs[activeFriendChatId] || [];
      const latestF = list.reduce((mx, m) => Math.max(mx, Number(m.createdAt || 0)), 0);
      markRoomSeen(`friend:${activeFriendChatId}`, Math.max(Date.now(), latestF + 1));
    }
  }, [user, mobileMenuOpen, section, gamingHubOpen, gamingRoom, activeFriendChatId, allPublicMessages, friendRecentMsgs]);

  // Compute live unread counts across Public Chat, all 20 Gaming Rooms, and every Friend Chat
  const unreadPublic = useMemo(() => {
    if (!user || (section === 'public' && !mobileMenuOpen)) return 0;
    const since = Number(lastSeenMap.public || 0);
    return allPublicMessages.filter((m) => {
      const r = String(m.room || 'general');
      return (r === 'general' || r === 'public') && m.senderId !== user.uid && !m.isAi && Number(m.createdAt || 0) > since;
    }).length;
  }, [user, section, mobileMenuOpen, allPublicMessages, lastSeenMap]);

  const unreadByGaming = useMemo(() => {
    const out = {};
    if (!user) return out;
    GAMING_ROOMS.forEach((g) => {
      const key = `gaming:${g.id}`;
      if (section === 'gaming' && !gamingHubOpen && !mobileMenuOpen && gamingRoom === g.id) {
        out[g.id] = 0;
        return;
      }
      const since = Number(lastSeenMap[key] || 0);
      out[g.id] = allPublicMessages.filter((m) => {
        const r = String(m.room || '');
        return (r === g.id || r === key) && m.senderId !== user.uid && !m.isAi && Number(m.createdAt || 0) > since;
      }).length;
    });
    return out;
  }, [user, section, gamingHubOpen, mobileMenuOpen, gamingRoom, allPublicMessages, lastSeenMap]);

  const unreadByFriend = useMemo(() => {
    const out = {};
    if (!user) return out;
    Object.entries(friendRecentMsgs).forEach(([chatId, list]) => {
      if (section === 'friends' && activeFriendChatId === chatId) {
        out[chatId] = 0;
        return;
      }
      const key = `friend:${chatId}`;
      const since = Number(lastSeenMap[key] || sessionStartRef.current);
      out[chatId] = (list || []).filter(
        (m) => m.senderId && m.senderId !== user.uid && m.createdAt > since
      ).length;
    });
    return out;
  }, [user, section, activeFriendChatId, friendRecentMsgs, lastSeenMap]);

  const totalUnreadFriends = useMemo(
    () => Object.values(unreadByFriend).reduce((acc, n) => acc + Number(n || 0), 0),
    [unreadByFriend]
  );

  // Unified scope for WebRTC Voice Calls (Friends Chat OR 1v1 Matchmaking Chat)
  const activeCallScope = useMemo(() => {
    if (section === 'friends' && activeFriendChatId) {
      return { col: 'friendChats', id: activeFriendChatId, peerName: activeFriendName || 'صديق' };
    }
    if (section === 'match' && matchStatus === 'matched' && activeMatchId) {
      return { col: 'privateMatches', id: activeMatchId, peerName: partnerName || 'مستخدم أونلاين' };
    }
    return null;
  }, [section, activeFriendChatId, activeFriendName, matchStatus, activeMatchId, partnerName]);

  const callScopeKey = activeCallScope ? `${activeCallScope.col}:${activeCallScope.id}` : '';

  const [gamesOpen, setGamesOpen] = useState(false);

  // Step back ONE level inside Community Chat when mobile Back is pressed
  const communityBackRef = useRef({});
  communityBackRef.current = {
    viewingProfile,
    gamesOpen,
    friendWatchPartyOpen,
    mobileMenuOpen,
    section,
    activeFriendChatId,
    user,
    matchStatus
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__chategyHandleCommunityBack = () => {
      const s = communityBackRef.current;
      if (s.viewingProfile) {
        setViewingProfile(null);
        return true;
      }
      if (s.gamesOpen) {
        setGamesOpen(false);
        return true;
      }
      if (s.friendWatchPartyOpen) {
        setFriendWatchPartyOpen(false);
        return true;
      }
      if (s.section === 'friends' && s.activeFriendChatId) {
        setActiveFriendChatId('');
        return true;
      }
      if (!s.mobileMenuOpen) {
        if (s.section === 'match' && s.user) {
          deleteDoc(doc(db, 'matchQueue', s.user.uid)).catch(() => {});
          if (s.matchStatus === 'searching') setMatchStatus('idle');
        }
        setMobileMenuOpen(true);
        return true;
      }
      return false; // Already at lobby → let App.jsx close CommunityChatModal
    };
    return () => {
      delete window.__chategyHandleCommunityBack;
    };
  }, []);

  const activeGameScope = useMemo(() => {
    if (section === 'friends' && activeFriendChatId) {
      return { col: 'friendChats', parentId: activeFriendChatId, room: 'private' };
    }
    if (section === 'match' && matchStatus === 'matched' && activeMatchId) {
      return { col: 'privateMatches', parentId: activeMatchId, room: 'private' };
    }
    return { col: 'communityGames', parentId: '', room: activePublicRoom };
  }, [section, activeFriendChatId, matchStatus, activeMatchId, activePublicRoom]);

  // Live Room DJ Music Player state (each user can close/mute locally without stopping it for others!)
  const [roomMusic, setRoomMusic] = useState(null);
  const [dismissedMusicKey, setDismissedMusicKey] = useState('');
  const [musicBusy, setMusicBusy] = useState(false);

  useEffect(() => {
    if (!user || (section !== 'public' && section !== 'gaming')) {
      setRoomMusic(null);
      return undefined;
    }
    const musicRef = doc(db, 'communityMusic', activePublicRoom);
    const unsub = onSnapshot(
      musicRef,
      (snap) => {
        if (!snap.exists()) {
          setRoomMusic(null);
          return;
        }
        const data = snap.data();
        // Auto-expire songs older than 30 minutes
        if (Date.now() - (data.startedAt || 0) > 30 * 60 * 1000) {
          setRoomMusic(null);
          return;
        }
        setRoomMusic(data);
      },
      () => {}
    );
    return () => unsub();
  }, [user, section, activePublicRoom]);

  // "اقفل كل الاغاني" → stop the room song instantly (silently, no AI chat text)
  const stopAllSongs = async () => {
    // Close locally right away
    setDismissedMusicKey(musicTrackKey || 'stopped');
    setRoomMusic(null);
    try {
      await deleteDoc(doc(db, 'communityMusic', activePublicRoom));
    } catch {
      // Only the requester/admin may delete for everyone; local close still applies
    }
  };

  const playSongInRoom = async (songQuery) => {
    if (!user || musicBusy) return;
    if (section !== 'public' && section !== 'gaming') return;
    const cleanQ = String(songQuery || '').trim();
    if (!cleanQ) return;
    setMusicBusy(true);
    setErrorMsg('');
    try {
      const headers = buildApiHeaders ? await buildApiHeaders() : { 'Content-Type': 'application/json' };
      const resp = await fetch('/api/search-song', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: cleanQ })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.videoId) {
        throw new Error(data.error || 'ملقتش الأغنية دي، جرّب اسم تاني!');
      }
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const now = Date.now();
      await setDoc(doc(db, 'communityMusic', activePublicRoom), {
        room: activePublicRoom,
        videoId: data.videoId,
        title: String(data.title || cleanQ).trim().slice(0, 140),
        requestedByUid: user.uid,
        requestedByName: safeName,
        startedAt: now
      });
      // Re-open locally for the requester (play silently without posting any AI text in chat!)
      setDismissedMusicKey('');
    } catch (err) {
      console.warn('Play song error:', err);
      setErrorMsg(err.message || 'تعذر تشغيل الأغنية حالياً.');
    } finally {
      setMusicBusy(false);
    }
  };

  // Real-time Matchmaking callout listener (auto-disappears the instant the waiter cancels or gets matched!)
  useEffect(() => {
    if (!user) {
      setWaitingMatchCount(0);
      return undefined;
    }
    const q = query(collection(db, 'matchQueue'), where('status', '==', 'waiting'), limit(10));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const freshOthers = snap.docs.filter((d) => {
          if (d.id === user.uid) return false;
          const ts = Number(d.data()?.createdAt || 0);
          return ts > 0 && now - ts < 3 * 60 * 1000;
        });
        setWaitingMatchCount(freshOthers.length);
      },
      () => setWaitingMatchCount(0)
    );
    return () => unsub();
  }, [user]);

  const friendUidSet = useMemo(() => {
    const s = new Set();
    if (!user) return s;
    friendChats.forEach((c) => {
      (c.participantIds || []).forEach((id) => {
        if (id !== user.uid) s.add(id);
      });
    });
    return s;
  }, [friendChats, user]);

  // 1. Live subscription for Public + Gaming rooms
  useEffect(() => {
    if (!user) return undefined;
    const q = query(
      collection(db, 'communityMessages'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setAllPublicMessages(list);
        setErrorMsg('');
      },
      (err) => {
        console.warn('Community chat listener error:', err);
        setErrorMsg('تعذر تحميل رسائل الشات حالياً.');
      }
    );
    return () => unsub();
  }, [user]);

  // 2. Live subscription for 1v1 Matchmaking Private Chat
  useEffect(() => {
    if (!user || !activeMatchId) {
      setPrivateMessages([]);
      return undefined;
    }

    const matchRef = doc(db, 'privateMatches', activeMatchId);
    const unsubMatch = onSnapshot(matchRef, (snap) => {
      if (!snap.exists() || snap.data()?.status === 'ended') {
        setErrorMsg('الشريك غادر المحادثة — اضغط "بحث عن شخص تاني" عشان تبدأ شات جديد!');
        setMatchStatus('idle');
        setActiveMatchId('');
        setPartnerUid('');
        setPartnerName('');
      }
    });

    const msgQ = query(
      collection(db, 'privateMatches', activeMatchId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubMsgs = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setPrivateMessages(list);
      },
      (err) => {
        console.warn('Private match messages error:', err);
      }
    );

    return () => {
      unsubMatch();
      unsubMsgs();
    };
  }, [user, activeMatchId]);

  // 3. Live subscription for Incoming Friend Requests + My Friend Chats
  useEffect(() => {
    if (!user) return undefined;

    const reqQ = query(collection(db, 'friendRequests'), where('toUid', '==', user.uid));
    const unsubReqs = onSnapshot(
      reqQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => r.status === 'pending')
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setIncomingRequests(list);
      },
      (err) => console.warn('Friend requests listener error:', err)
    );

    const chatsQ = query(
      collection(db, 'friendChats'),
      where('participantIds', 'array-contains', user.uid)
    );
    const unsubChats = onSnapshot(
      chatsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setFriendChats(list);
        setActiveFriendChatId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id || '';
        });
      },
      (err) => console.warn('Friend chats listener error:', err)
    );

    return () => {
      unsubReqs();
      unsubChats();
    };
  }, [user]);

  // 4. Live subscription for Active Friend Chat Messages
  useEffect(() => {
    if (!user || !activeFriendChatId) {
      setFriendMessages([]);
      return undefined;
    }
    const msgQ = query(
      collection(db, 'friendChats', activeFriendChatId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setFriendMessages(list);
      },
      (err) => console.warn('Friend messages error:', err)
    );
    return () => unsub();
  }, [user, activeFriendChatId]);

  // Cleanup WebRTC media & peer connection helper
  const cleanupRtc = () => {
    iceUnsubsRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
    iceUnsubsRef.current = [];
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (callScreenStreamRef.current) {
      callScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      callScreenStreamRef.current = null;
    }
    callVideoSenderRef.current = null;
    setIsCallSharingScreen(false);
    setLocalCallScreenStream(null);
    setRemoteCallScreenStream(null);
    if (callCamStreamRef.current) {
      callCamStreamRef.current.getTracks().forEach((t) => t.stop());
      callCamStreamRef.current = null;
    }
    setIsCallCameraOn(false);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
    }
    remoteDescSetRef.current = false;
    pendingIceRef.current = [];
    setMicMuted(false);
    setRtcIceState('');
    setAudioBlocked(false);
    setCallSeconds(0);
  };

  const stopCallScreenShare = () => {
    if (callScreenStreamRef.current) {
      callScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      callScreenStreamRef.current = null;
    }
    setIsCallSharingScreen(false);
    const camTrack = callCamStreamRef.current?.getVideoTracks?.()[0] || null;
    setLocalCallScreenStream(camTrack ? callCamStreamRef.current : null);
    if (callVideoSenderRef.current) {
      callVideoSenderRef.current.replaceTrack(camTrack).catch(() => {});
    }
  };

  const toggleCallCamera = async () => {
    setErrorMsg('');
    if (isCallCameraOn) {
      if (callCamStreamRef.current) {
        callCamStreamRef.current.getTracks().forEach((t) => t.stop());
        callCamStreamRef.current = null;
      }
      setIsCallCameraOn(false);
      if (!isCallSharingScreen) {
        setLocalCallScreenStream(null);
        if (callVideoSenderRef.current) {
          callVideoSenderRef.current.replaceTrack(null).catch(() => {});
        }
      }
      return;
    }

    if (!callVideoSenderRef.current) {
      setErrorMsg('استنى المكالمة تتصل الأول وبعدين افتح الكاميرا 📹.');
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) {
        camStream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (callScreenStreamRef.current) {
        callScreenStreamRef.current.getTracks().forEach((t) => t.stop());
        callScreenStreamRef.current = null;
        setIsCallSharingScreen(false);
      }
      callCamStreamRef.current = camStream;
      setLocalCallScreenStream(camStream);
      setIsCallCameraOn(true);
      await callVideoSenderRef.current.replaceTrack(camTrack);
    } catch {
      setErrorMsg('اسمح للتطبيق بالكاميرا عشان الفيديو كول يشتغل 📹.');
    }
  };

  const startCallScreenShare = async () => {
    setErrorMsg('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('مشاركة الشاشة مدعومة على الكمبيوتر وتطبيق ويندوز ومتصفح Chrome/Edge 🖥️');
      return;
    }
    if (!callVideoSenderRef.current) {
      setErrorMsg('استنى المكالمة تتصل الأول وبعدين افتح مشاركة الشاشة.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 }, width: { ideal: 1280 } },
        audio: false
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (callScreenStreamRef.current) {
        callScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      callScreenStreamRef.current = stream;
      setLocalCallScreenStream(stream);
      setIsCallSharingScreen(true);
      videoTrack.onended = () => stopCallScreenShare();
      await callVideoSenderRef.current.replaceTrack(videoTrack);
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setErrorMsg('تعذر فتح مشاركة الشاشة على هذا الجهاز.');
      }
    }
  };

  useEffect(() => {
    if (remoteCallVideoRef.current && remoteCallScreenStream) {
      remoteCallVideoRef.current.srcObject = remoteCallScreenStream;
      remoteCallVideoRef.current.play().catch(() => {});
    }
  }, [remoteCallScreenStream]);

  useEffect(() => {
    if (localCallVideoRef.current && localCallScreenStream) {
      localCallVideoRef.current.srcObject = localCallScreenStream;
      localCallVideoRef.current.play().catch(() => {});
    }
  }, [localCallScreenStream]);

  const attachRemoteAudio = (pc) => {
    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
    }

    pc.ontrack = (event) => {
      const track = event.track;
      if (track?.kind === 'video') {
        const videoStream = new MediaStream([track]);
        track.onunmute = () => setRemoteCallScreenStream(videoStream);
        track.onmute = () => setRemoteCallScreenStream(null);
        track.onended = () => setRemoteCallScreenStream(null);
        if (!track.muted && track.readyState === 'live') {
          setRemoteCallScreenStream(videoStream);
        }
        return;
      }

      if (event.streams && event.streams[0]) {
        event.streams[0].getAudioTracks().forEach((t) => {
          if (!remoteStream.getTracks().some((ex) => ex.id === t.id)) {
            remoteStream.addTrack(t);
          }
        });
      } else if (track && track.kind === 'audio') {
        if (!remoteStream.getTracks().some((ex) => ex.id === track.id)) {
          remoteStream.addTrack(track);
        }
      }

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1.0;
        remoteAudioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    };

    const syncConnState = () => {
      const state = pc.iceConnectionState || pc.connectionState;
      if (state === 'connected' || state === 'completed') {
        setRtcIceState('connected');
        if (remoteAudioRef.current) {
          remoteAudioRef.current
            .play()
            .then(() => setAudioBlocked(false))
            .catch(() => setAudioBlocked(true));
        }
      } else if (state === 'failed' || state === 'disconnected') {
        setRtcIceState('failed');
      } else if (state === 'checking' || state === 'new') {
        setRtcIceState('connecting');
      }
    };
    pc.oniceconnectionstatechange = syncConnState;
    pc.onconnectionstatechange = syncConnState;
  };

  const forcePlayRemoteAudio = () => {
    if (!remoteAudioRef.current) return;
    remoteAudioRef.current.muted = false;
    remoteAudioRef.current.volume = 1.0;
    remoteAudioRef.current
      .play()
      .then(() => setAudioBlocked(false))
      .catch(() => setAudioBlocked(true));
  };

  // Call duration timer
  useEffect(() => {
    if (callState !== 'connected') {
      setCallSeconds(0);
      return undefined;
    }
    const iv = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [callState]);

  // 5. Live WebRTC Call Signaling listener on activeCallScope (Friends OR Matchmaking)
  useEffect(() => {
    if (!user || !callScopeKey) {
      setCallDoc(null);
      updateCallState('idle');
      cleanupRtc();
      return undefined;
    }

    const [colName, roomId] = callScopeKey.split(':');
    const callRef = doc(db, colName, roomId, 'calls', 'active');
    const unsub = onSnapshot(callRef, async (snap) => {
      if (!snap.exists()) {
        setCallDoc(null);
        if (callStateRef.current !== 'idle') {
          cleanupRtc();
          updateCallState('idle');
        }
        return;
      }

      const data = snap.data();
      setCallDoc(data);

      // Ignore stale calls older than 2 minutes
      const isFresh = Date.now() - (data.updatedAt || 0) < 120000;

      if (data.status === 'ended' || !isFresh) {
        if (pcRef.current || callStateRef.current !== 'idle') {
          cleanupRtc();
          updateCallState('idle');
        }
        return;
      }

      if (data.status === 'ringing') {
        if (data.callerUid === user.uid) {
          updateCallState('calling');
        } else {
          updateCallState('ringing_in');
        }
      } else if (data.status === 'connected') {
        updateCallState('connected');
        // Caller receives callee's SDP answer
        if (
          data.callerUid === user.uid &&
          pcRef.current &&
          data.answerSdp &&
          !remoteDescSetRef.current
        ) {
          try {
            const answer = JSON.parse(data.answerSdp);
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
            remoteDescSetRef.current = true;
            for (const c of pendingIceRef.current) {
              try {
                await pcRef.current.addIceCandidate(new RTCIceCandidate(c));
              } catch {
                // ignore
              }
            }
            pendingIceRef.current = [];
            forcePlayRemoteAudio();
          } catch (err) {
            console.warn('Error applying remote answer:', err);
          }
        }
      }
    });

    return () => {
      unsub();
      cleanupRtc();
      updateCallState('idle');
    };
  }, [user, callScopeKey]);

  const clearCandidatesCollection = async (colName, roomId, subName) => {
    try {
      const snap = await getDocs(collection(db, colName, roomId, 'calls', 'active', subName));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch {
      // ignore
    }
  };

  const startVoiceCall = async (withVideo = false) => {
    if (!user || !activeCallScope) return;
    const { col: colName, id: roomId } = activeCallScope;
    setErrorMsg('');
    try {
      // Unlock audio element directly inside user click gesture
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1.0;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      cleanupRtc();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      setRtcIceState('connecting');

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
      callVideoSenderRef.current = videoTransceiver.sender;
      attachRemoteAudio(pc);

      if (withVideo === true) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false
          });
          const camTrack = camStream.getVideoTracks()[0];
          if (camTrack) {
            callCamStreamRef.current = camStream;
            setLocalCallScreenStream(camStream);
            setIsCallCameraOn(true);
            await callVideoSenderRef.current.replaceTrack(camTrack);
          }
        } catch {
          setErrorMsg('الكاميرا مش متاحة، بدأنا مكالمة صوتية 🎙️');
        }
      }

      // Buffer ICE candidates BEFORE setLocalDescription so ZERO candidates are lost!
      let callDocReady = false;
      const bufferedLocalIce = [];
      const pushCallerIce = async (cand) => {
        if (!cand?.candidate) return;
        try {
          await addDoc(collection(db, colName, roomId, 'calls', 'active', 'callerCandidates'), {
            candidate: String(cand.candidate).slice(0, 2000),
            sdpMid: String(cand.sdpMid || '').slice(0, 100),
            sdpMLineIndex: Number.isInteger(cand.sdpMLineIndex) ? cand.sdpMLineIndex : 0,
            senderUid: user.uid,
            createdAt: Date.now()
          });
        } catch {
          // ignore
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (callDocReady) {
          pushCallerIce(event.candidate);
        } else {
          bufferedLocalIce.push(event.candidate);
        }
      };

      await clearCandidatesCollection(colName, roomId, 'callerCandidates');
      await clearCandidatesCollection(colName, roomId, 'calleeCandidates');

      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);

      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const callRef = doc(db, colName, roomId, 'calls', 'active');
      const existing = await getDoc(callRef);
      const payload = {
        callerUid: user.uid,
        callerName: safeName,
        status: 'ringing',
        offerSdp: JSON.stringify(offer),
        answerSdp: '',
        updatedAt: Date.now()
      };

      if (existing.exists() && existing.data()?.status !== 'ended') {
        await updateDoc(callRef, { status: 'ended', updatedAt: Date.now() }).catch(() => {});
      }
      await setDoc(callRef, payload);
      updateCallState('calling');

      // Flush buffered local ICE candidates now that calls/active exists & is ringing!
      callDocReady = true;
      for (const c of bufferedLocalIce) {
        pushCallerIce(c);
      }

      const unsubCalleeIce = onSnapshot(
        collection(db, colName, roomId, 'calls', 'active', 'calleeCandidates'),
        (snap) => {
          snap.docChanges().forEach(async (change) => {
            if (change.type !== 'added') return;
            const c = change.doc.data();
            const iceObj = { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex };
            if (remoteDescSetRef.current && pcRef.current) {
              try {
                await pcRef.current.addIceCandidate(new RTCIceCandidate(iceObj));
              } catch {
                // ignore
              }
            } else {
              pendingIceRef.current.push(iceObj);
            }
          });
        }
      );
      iceUnsubsRef.current.push(unsubCalleeIce);
    } catch (err) {
      console.warn('Voice call start error:', err);
      cleanupRtc();
      updateCallState('idle');
      setErrorMsg('اسمح بالوصول للميكروفون عشان تبدأ المكالمة 🎤');
    }
  };

  const answerVoiceCall = async (withVideo = false) => {
    if (!user || !activeCallScope || !callDoc?.offerSdp) return;
    const { col: colName, id: roomId } = activeCallScope;
    setErrorMsg('');
    try {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1.0;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      cleanupRtc();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      setRtcIceState('connecting');

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      attachRemoteAudio(pc);

      let answerReady = false;
      const bufferedCalleeIce = [];
      const pushCalleeIce = async (cand) => {
        if (!cand?.candidate) return;
        try {
          await addDoc(collection(db, colName, roomId, 'calls', 'active', 'calleeCandidates'), {
            candidate: String(cand.candidate).slice(0, 2000),
            sdpMid: String(cand.sdpMid || '').slice(0, 100),
            sdpMLineIndex: Number.isInteger(cand.sdpMLineIndex) ? cand.sdpMLineIndex : 0,
            senderUid: user.uid,
            createdAt: Date.now()
          });
        } catch {
          // ignore
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (answerReady) {
          pushCalleeIce(event.candidate);
        } else {
          bufferedCalleeIce.push(event.candidate);
        }
      };

      const offer = JSON.parse(callDoc.offerSdp);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      remoteDescSetRef.current = true;

      // Bind to the caller's negotiated video transceiver so bidirectional Video Call & Screen Share ALWAYS work!
      const existingVideoTr =
        pc.getTransceivers().find((t) => t.receiver?.track?.kind === 'video') ||
        pc.addTransceiver('video', { direction: 'sendrecv' });
      existingVideoTr.direction = 'sendrecv';
      callVideoSenderRef.current = existingVideoTr.sender;

      if (withVideo === true) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false
          });
          const camTrack = camStream.getVideoTracks()[0];
          if (camTrack) {
            callCamStreamRef.current = camStream;
            setLocalCallScreenStream(camStream);
            setIsCallCameraOn(true);
            await callVideoSenderRef.current.replaceTrack(camTrack);
          }
        } catch {
          // continue audio-only if camera unavailable
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const callRef = doc(db, colName, roomId, 'calls', 'active');
      await updateDoc(callRef, {
        status: 'connected',
        answerSdp: JSON.stringify(answer),
        updatedAt: Date.now()
      });
      updateCallState('connected');

      answerReady = true;
      for (const c of bufferedCalleeIce) {
        pushCalleeIce(c);
      }

      const unsubCallerIce = onSnapshot(
        collection(db, colName, roomId, 'calls', 'active', 'callerCandidates'),
        (snap) => {
          snap.docChanges().forEach(async (change) => {
            if (change.type !== 'added') return;
            const c = change.doc.data();
            const iceObj = { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex };
            if (pcRef.current) {
              try {
                await pcRef.current.addIceCandidate(new RTCIceCandidate(iceObj));
              } catch {
                // ignore
              }
            }
          });
        }
      );
      iceUnsubsRef.current.push(unsubCallerIce);
      forcePlayRemoteAudio();
    } catch (err) {
      console.warn('Voice call answer error:', err);
      cleanupRtc();
      updateCallState('idle');
      setErrorMsg('اسمح بالوصول للميكروفون عشان ترد على المكالمة 🎤');
    }
  };

  const endVoiceCall = async () => {
    const scope = activeCallScope;
    cleanupRtc();
    updateCallState('idle');
    if (scope) {
      try {
        const callRef = doc(db, scope.col, scope.id, 'calls', 'active');
        await updateDoc(callRef, {
          status: 'ended',
          updatedAt: Date.now()
        });
      } catch {
        // ignore
      }
    }
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    const next = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  // Friend request helpers
  const sendFriendRequest = async (targetUid, targetName) => {
    if (!user || !targetUid || targetUid === user.uid) return;
    if (friendUidSet.has(targetUid)) {
      setFriendNotice(`${targetName} موجود بالفعل في قائمة أصدقائك ✅`);
      setTimeout(() => setFriendNotice(''), 2800);
      return;
    }
    const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
    const safePhoto = typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
      ? user.photoURL.slice(0, 512)
      : '';
    const safeTarget = String(targetName || 'مستخدم').trim().slice(0, 60) || 'مستخدم';
    const reqId = `${user.uid}_${targetUid}`;

    try {
      await setDoc(doc(db, 'friendRequests', reqId), {
        fromUid: user.uid,
        fromName: safeName,
        fromPhoto: safePhoto,
        toUid: targetUid,
        toName: safeTarget,
        status: 'pending',
        createdAt: Date.now()
      });
      setSentRequestUids((prev) => ({ ...prev, [targetUid]: true }));
      setFriendNotice(`تم إرسال طلب صداقة لـ ${safeTarget} ✅`);
      setTimeout(() => setFriendNotice(''), 3200);
    } catch (err) {
      console.warn('Send friend request error:', err);
      setErrorMsg('حصلت مشكلة أثناء إرسال طلب الصداقة.');
    }
  };

  const acceptFriendRequest = async (req) => {
    if (!user || !req) return;
    const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
    const sorted = [req.fromUid, user.uid].sort();
    const chatId = `${sorted[0]}_${sorted[1]}`;
    try {
      // Create friendChats FIRST while friendRequest is still 'pending' (matches 5/5 security rules)
      await setDoc(doc(db, 'friendChats', chatId), {
        participantIds: sorted,
        participantNames: {
          [req.fromUid]: String(req.fromName || 'صديق').trim().slice(0, 60) || 'صديق',
          [user.uid]: safeName
        },
        createdAt: Date.now()
      });
      await updateDoc(doc(db, 'friendRequests', req.id), { status: 'accepted' });
      setActiveFriendChatId(chatId);
      setSection('friends');
      setFriendNotice(`بقيتوا أصدقاء أنت و${req.fromName} 🎉 تقدروا تتكلموا وتتصلوا في أي وقت!`);
      setTimeout(() => setFriendNotice(''), 3500);
    } catch (err) {
      console.warn('Accept friend error:', err);
      setErrorMsg('تعذر قبول طلب الصداقة حالياً.');
    }
  };

  const rejectFriendRequest = async (req) => {
    if (!user || !req) return;
    try {
      await updateDoc(doc(db, 'friendRequests', req.id), { status: 'rejected' });
    } catch {
      // ignore
    }
  };

  // Cleanup matchmaking queue on unmount or close
  const cleanupQueue = async () => {
    if (queueUnsubRef.current) {
      queueUnsubRef.current();
      queueUnsubRef.current = null;
    }
    if (user) {
      try {
        await deleteDoc(doc(db, 'matchQueue', user.uid));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    return () => {
      cleanupQueue();
      cleanupRtc();
    };
  }, []);

  const visibleMessages = useMemo(() => {
    if (section === 'match') return privateMessages;
    if (section === 'friends') return friendMessages;
    return allPublicMessages.filter((m) => (m.room || 'general') === activePublicRoom);
  }, [section, privateMessages, friendMessages, allPublicMessages, activePublicRoom]);

  const avatarsByUid = useProfileAvatars(
    [
      ...visibleMessages.filter((m) => !m.isAi && m.senderId).map((m) => m.senderId),
      ...friendChats.map((fc) => (fc.participantIds || []).find((id) => id !== user?.uid)).filter(Boolean),
    ],
    Boolean(user)
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, section, gamingRoom, activeFriendChatId]);

  // Start 1v1 Matchmaking
  const startMatchmaking = async () => {
    if (!user) return;
    setErrorMsg('');
    setMatchStatus('searching');
    await cleanupQueue();

    const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
    const now = Date.now();

    try {
      const q = query(
        collection(db, 'matchQueue'),
        where('status', '==', 'waiting'),
        limit(15)
      );
      const snap = await getDocs(q);
      const candidate = snap.docs.find((d) => {
        const data = d.data();
        return d.id !== user.uid && now - (data.createdAt || 0) < 120000;
      });

      if (candidate) {
        const otherUid = candidate.id;
        const otherName = String(candidate.data()?.displayName || 'مستخدم أونلاين').slice(0, 60);
        const matchDoc = await addDoc(collection(db, 'privateMatches'), {
          participantIds: [otherUid, user.uid],
          participantNames: { [otherUid]: otherName, [user.uid]: safeName },
          status: 'active',
          createdAt: Date.now()
        });

        await updateDoc(doc(db, 'matchQueue', otherUid), {
          status: 'matched',
          matchedByUid: user.uid,
          matchedByName: safeName,
          matchId: matchDoc.id,
          updatedAt: Math.max(Date.now(), Number(candidate.data()?.createdAt) || 0)
        });

        setPartnerUid(otherUid);
        setPartnerName(otherName);
        setActiveMatchId(matchDoc.id);
        setMatchStatus('matched');
        return;
      }

      const myQueueRef = doc(db, 'matchQueue', user.uid);
      await setDoc(myQueueRef, {
        uid: user.uid,
        displayName: safeName,
        status: 'waiting',
        matchedByUid: '',
        matchedByName: '',
        matchId: '',
        createdAt: now,
        updatedAt: now
      });

      queueUnsubRef.current = onSnapshot(myQueueRef, async (docSnap) => {
        const data = docSnap.data();
        if (data?.status === 'matched' && data.matchId) {
          setPartnerUid(data.matchedByUid || '');
          setPartnerName(data.matchedByName || 'مستخدم أونلاين');
          setActiveMatchId(data.matchId);
          setMatchStatus('matched');
          await cleanupQueue();
        }
      });
    } catch (err) {
      console.warn('Matchmaking error:', err);
      setMatchStatus('idle');
      setErrorMsg('حصلت مشكلة في الماتشميكنج، جرب تاني.');
    }
  };

  const leaveMatch = async (searchAgain = false) => {
    const oldMatchId = activeMatchId;
    await cleanupQueue();
    setActiveMatchId('');
    setPartnerUid('');
    setPartnerName('');
    setMatchStatus('idle');
    if (oldMatchId) {
      try {
        await updateDoc(doc(db, 'privateMatches', oldMatchId), { status: 'ended' });
      } catch {
        // ignore
      }
    }
    if (searchAgain) {
      setTimeout(() => startMatchmaking(), 250);
    }
  };

  const handleFriendStudyFilePick = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded = [];
    for (const file of files) {
      if (file.size > 12 * 1024 * 1024) {
        setErrorMsg(`الملف "${file.name}" أكبر من 12 ميجا.`);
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
            data: base64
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
            content: content.slice(0, 24000)
          });
        }
      }
    }
    if (loaded.length > 0) {
      setFriendStudyAtts((prev) => [...prev, ...loaded].slice(0, 4));
      setErrorMsg('');
    }
  };

  // Summon ChatEGY AI inside Public, Gaming, 1v1 Match, or Friend chat (with Study Lecture support!)
  const summonAiInRoom = async (promptOverride = '', forceStudy = false) => {
    if (!user || aiBusy) return;
    if (section === 'match' && !activeMatchId) return;
    if (section === 'friends' && !activeFriendChatId) return;

    setAiBusy(true);
    setErrorMsg('');
    const currentAtts = section === 'friends' ? [...friendStudyAtts] : [];
    const isStudy = Boolean(forceStudy) || currentAtts.length > 0;

    try {
      if (section === 'friends' && currentAtts.length > 0) {
        const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
        const safePhoto =
          typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
            ? user.photoURL.slice(0, 512)
            : '';
        const namesLabel = currentAtts.map((a) => a.name).join('، ').slice(0, 240);
        await addDoc(collection(db, 'friendChats', activeFriendChatId, 'messages'), {
          senderId: user.uid,
          senderName: safeName,
          senderPhoto: safePhoto,
          isOwner: Boolean(isOwner),
          isAi: false,
          text: `📚 رفع محاضرة للمذاكرة سوا: ${namesLabel}${promptOverride ? `\n📝 ${promptOverride}` : ''}`.slice(0, 1000),
          createdAt: Date.now()
        }).catch(() => {});
        setFriendStudyAtts([]);
      }

      const roomLabel =
        section === 'match'
          ? `شات ماتشميكنج ثنائي (2 بس) مع ${partnerName}`
          : section === 'friends'
            ? `شات مذاكرة خاص بين أصدقاء مع ${activeFriendName}`
            : section === 'gaming'
              ? GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || gamingRoom
              : 'الشات العام';

      const recentContext = visibleMessages.slice(-8).map((m) => ({
        senderName: m.senderName,
        text: m.text
      }));

      const headers = buildApiHeaders ? await buildApiHeaders(true) : { 'Content-Type': 'application/json' };
      const resp = await fetch('/api/community-ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: promptOverride || draft.trim(),
          roomLabel,
          recentMessages: recentContext,
          callerName: user.displayName || 'صاحبي',
          studyMode: isStudy,
          attachments: currentAtts
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'تعذر استدعاء شات إيجي حالياً');
      }

      const isPrivateRoom = section === 'match' || section === 'friends';
      const maxLen = isPrivateRoom ? 7600 : 500;
      const aiPayload = {
        senderId: user.uid,
        senderName: isStudy ? 'شات إيجي AI 🎓' : 'شات إيجي AI 🤖',
        senderPhoto: '',
        isOwner: false,
        isAi: true,
        text: String(data.reply).trim().slice(0, maxLen),
        createdAt: Date.now()
      };

      if (section === 'match') {
        await addDoc(collection(db, 'privateMatches', activeMatchId, 'messages'), aiPayload);
      } else if (section === 'friends') {
        await addDoc(collection(db, 'friendChats', activeFriendChatId, 'messages'), aiPayload);
      } else {
        await addDoc(collection(db, 'communityMessages'), {
          ...aiPayload,
          room: activePublicRoom
        });
      }
    } catch (err) {
      console.warn('Summon AI error:', err);
      setErrorMsg(err.message || 'تعذر استدعاء شات إيجي دلوقتي.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || !user || sending) return;
    if (section === 'match' && !activeMatchId) return;
    if (section === 'friends' && !activeFriendChatId) return;

    setSending(true);
    setErrorMsg('');

    const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
    const safePhoto =
      typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
        ? user.photoURL.slice(0, 512)
        : '';

    const baseMsg = {
      senderId: user.uid,
      senderName: safeName,
      senderPhoto: safePhoto,
      isOwner: Boolean(isOwner),
      isAi: false,
      text: clean.slice(0, 500),
      createdAt: Date.now()
    };

    try {
      if (section === 'match') {
        await addDoc(collection(db, 'privateMatches', activeMatchId, 'messages'), baseMsg);
      } else if (section === 'friends') {
        await addDoc(collection(db, 'friendChats', activeFriendChatId, 'messages'), baseMsg);
      } else {
        await addDoc(collection(db, 'communityMessages'), {
          ...baseMsg,
          room: activePublicRoom
        });
      }
      setDraft('');

      // Detect live DJ song request: "شغل اغنية ..." / "شغل ..." / "play ..."
      const songMatch =
        (section === 'public' || section === 'gaming')
          ? clean.match(
              /(?:(?:@شات\s*[إا]يجي|@ai|يا\s*شات\s*[إا]يجي|يا\s*ذكاء|ذكاء)\s*)?(?:شغّ?ل(?:لي|لنا|نا)?|حط(?:لي|لنا)?|اسمعنا|سمّ?عنا)\s*(?:اغني[ةه]|أغني[ةه]|مهرجان|موسيق[ىي]|تراك|أغاني|اغاني)?\s+(.+)/i
            ) || clean.match(/^(?:play|\/play)\s+(.+)/i)
          : null;

      const stopSongIntent =
        (section === 'public' || section === 'gaming') &&
        /(?:اقفل|قفل|وقف|سكّ?ت|اطفي|اطفى|أطفي|ايقاف|إيقاف|stop)\s*(?:لي|لنا)?\s*(?:كل\s*)?(?:ال)?(?:اغاني|أغاني|اغنيه|اغنية|أغنية|أغنيه|الموسيقى|موسيقى|المزيكا|مزيكا|الصوت|music|songs?)/i.test(clean);

      if (stopSongIntent) {
        stopAllSongs();
      } else if (songMatch && songMatch[1]?.trim()) {
        playSongInRoom(songMatch[1].trim());
      } else if (/(@شات\s*ايجي|@شات\s*إيجي|@ai|يا\s*شات\s*ايجي|يا\s*شات\s*إيجي)/i.test(clean)) {
        summonAiInRoom(clean);
      }
    } catch (err) {
      console.warn('Send message error:', err);
      setErrorMsg('تعذر إرسال الرسالة، تأكد إنك مسجّل بحساب Google.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId) => {
    try {
      if (section === 'match' && activeMatchId) {
        await deleteDoc(doc(db, 'privateMatches', activeMatchId, 'messages', msgId));
      } else if (section === 'friends' && activeFriendChatId) {
        await deleteDoc(doc(db, 'friendChats', activeFriendChatId, 'messages', msgId));
      } else {
        await deleteDoc(doc(db, 'communityMessages', msgId));
      }
    } catch (err) {
      console.warn('Delete message error:', err);
    }
  };

  const musicTrackKey = roomMusic ? `${roomMusic.videoId}_${roomMusic.startedAt}` : '';
  const isMusicLocallyClosed = Boolean(musicTrackKey && dismissedMusicKey === musicTrackKey);

  const renderCallScreenStage = () => {
    if (!remoteCallScreenStream && !localCallScreenStream) return null;
    const openFs = (videoEl) => {
      if (!videoEl) return;
      if (videoEl.requestFullscreen) videoEl.requestFullscreen().catch(() => {});
      else if (videoEl.webkitEnterFullscreen) videoEl.webkitEnterFullscreen();
    };
    return (
      <div className="screen-share-stage compact">
        {remoteCallScreenStream && (
          <div className="screen-share-tile">
            <div className="screen-share-tile-head">
              <span>🖥️ شاشة الطرف الآخر (لايف)</span>
              <button
                type="button"
                className="screen-share-fs-btn"
                onClick={() => openFs(remoteCallVideoRef.current)}
              >
                <Maximize2 size={13} /> تكبير
              </button>
            </div>
            <video
              ref={remoteCallVideoRef}
              className="screen-share-video"
              autoPlay
              playsInline
            />
          </div>
        )}
        {localCallScreenStream && (
          <div className="screen-share-tile">
            <div className="screen-share-tile-head">
              <span>🖥️ شاشتك لايف (صوتك شغال حتى بره التطبيق)</span>
              <button
                type="button"
                className="screen-share-fs-btn"
                onClick={() => openFs(localCallVideoRef.current)}
              >
                <Maximize2 size={13} /> تكبير
              </button>
            </div>
            <video
              ref={localCallVideoRef}
              className="screen-share-video"
              autoPlay
              playsInline
              muted
            />
          </div>
        )}
      </div>
    );
  };

  const renderMessagesArea = () => (
    <>
      <div className="community-messages-list">
        {visibleMessages.length === 0 && (
          <div className="community-empty">
            مفيش رسايل هنا لسه — ابدأ الكلام، أو اكتب <strong>شغل اغنية [اسم الأغنية] 🎵</strong>، أو اضغط <strong>استدعاء شات إيجي 🤖</strong>! 👋
          </div>
        )}
        {visibleMessages.map((m) => {
          const isMine = !m.isAi && m.senderId === user.uid;
          const canDelete = isOwner || m.senderId === user.uid;
          const canAddFriend =
            !m.isAi &&
            m.senderId &&
            m.senderId !== user.uid &&
            !friendUidSet.has(m.senderId);
          return (
            <div
              key={m.id}
              className={`community-msg-row ${isMine ? 'mine' : ''} ${m.isOwner && !m.isAi ? 'dev-msg' : ''} ${m.isAi ? 'ai-msg' : ''}`}
            >
              {m.isAi ? (
                <div className="community-avatar community-avatar-ai">
                  <Bot size={16} />
                </div>
              ) : (
                <button
                  type="button"
                  className="community-avatar-btn"
                  title={`عرض بروفايل ${m.senderName}`}
                  onClick={() =>
                    m.senderId &&
                    setViewingProfile({
                      uid: m.senderId,
                      name: m.senderName,
                      photo: m.senderPhoto || ''
                    })
                  }
                >
                  {(avatarsByUid[m.senderId] || m.senderPhoto) ? (
                    <img
                      src={avatarsByUid[m.senderId] || m.senderPhoto}
                      alt=""
                      className="community-avatar"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="community-avatar community-avatar-fallback">
                      {String(m.senderName || 'م').slice(0, 1)}
                    </div>
                  )}
                </button>
              )}
              <div className="community-bubble">
                <div className="community-bubble-head">
                  <span
                    className={`community-sender-name ${!m.isAi && m.senderId ? 'clickable-profile-name' : ''}`}
                    onClick={() =>
                      !m.isAi &&
                      m.senderId &&
                      setViewingProfile({
                        uid: m.senderId,
                        name: m.senderName,
                        photo: m.senderPhoto || ''
                      })
                    }
                  >
                    {m.senderName}
                    {m.isOwner && !m.isAi && (
                      <span className="community-dev-badge">
                        <Crown size={11} /> المطوّر
                      </span>
                    )}
                    {m.isAi && (
                      <span className="community-ai-badge">
                        <Sparkles size={10} /> ذكاء اصطناعي
                      </span>
                    )}
                  </span>
                  {canAddFriend && (
                    <button
                      type="button"
                      className="community-add-friend-mini"
                      disabled={Boolean(sentRequestUids[m.senderId])}
                      onClick={() => sendFriendRequest(m.senderId, m.senderName)}
                      title={`إضافة ${m.senderName} لقائمة الأصدقاء`}
                    >
                      {sentRequestUids[m.senderId] ? (
                        <>
                          <Check size={11} /> تم الإرسال
                        </>
                      ) : (
                        <>
                          <UserPlus size={11} /> إضافة صديق
                        </>
                      )}
                    </button>
                  )}
                  <span className="community-time">{formatTime(m.createdAt)}</span>
                  {canDelete && (
                    <button
                      type="button"
                      className="community-del-btn"
                      title="حذف الرسالة"
                      onClick={() => handleDelete(m.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div className="community-bubble-text" style={{ whiteSpace: 'pre-wrap' }}>
                  {m.isAi
                    ? parseMessageSegments(m.text).map((seg, sIdx) =>
                        seg.type === 'mcq' ? (
                          <InteractiveMcqCard key={sIdx} quiz={seg.data} />
                        ) : seg.type === 'text' ? (
                          <div key={sIdx}>{seg.content}</div>
                        ) : null
                      )
                    : m.text}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {gamesOpen && (
        <ChatGamesPanel
          user={user}
          isOwner={isOwner}
          scope={activeGameScope}
          onClose={() => setGamesOpen(false)}
          onPostChatNote={async (noteText) => {
            if (!user || !noteText) return;
            const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
            const safePhoto =
              typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
                ? user.photoURL.slice(0, 512)
                : '';
            const payload = {
              senderId: user.uid,
              senderName: safeName,
              senderPhoto: safePhoto,
              isOwner: Boolean(isOwner),
              isAi: false,
              text: String(noteText).trim().slice(0, 500),
              createdAt: Date.now()
            };
            try {
              if (section === 'match' && activeMatchId) {
                await addDoc(collection(db, 'privateMatches', activeMatchId, 'messages'), payload);
              } else if (section === 'friends' && activeFriendChatId) {
                await addDoc(collection(db, 'friendChats', activeFriendChatId, 'messages'), payload);
              } else {
                await addDoc(collection(db, 'communityMessages'), { ...payload, room: activePublicRoom });
              }
            } catch {
              // ignore
            }
          }}
        />
      )}

      {friendNotice && <div className="community-notice">{friendNotice}</div>}
      {errorMsg && <div className="community-error">{errorMsg}</div>}

      {section === 'friends' && friendStudyAtts.length > 0 && (
        <div className="study-attach-bar">
          <div className="study-attach-pills">
            {friendStudyAtts.map((att) => (
              <span key={att.id} className="study-attach-pill">
                📄 {att.name}
                <button
                  type="button"
                  onClick={() => setFriendStudyAtts((prev) => prev.filter((x) => x.id !== att.id))}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary study-explain-now-btn"
            disabled={aiBusy}
            onClick={() =>
              summonAiInRoom(
                draft.trim() || 'اشرحلنا المحاضرة دي كلها سلايد سلايد بالتفصيل الممل مع أهم نقاط الامتحان وأسئلة MCQ!',
                true
              )
            }
          >
            <BookOpen size={14} />
            {aiBusy ? 'شات إيجي بيشرح...' : 'اشرح المحاضرة سلايد سلايد سوا 🧠'}
          </button>
        </div>
      )}

      <form className="community-composer" onSubmit={handleSend}>
        {section === 'friends' && (
          <>
            <input
              ref={friendStudyInputRef}
              type="file"
              accept=".pdf,image/*,.txt,.md"
              multiple
              hidden
              onChange={handleFriendStudyFilePick}
            />
            <button
              type="button"
              className="community-attach-btn"
              onClick={() => friendStudyInputRef.current?.click()}
              title="ارفع محاضرة PDF أو صور سلايدات للمذاكرة مع صاحبك وشات إيجي"
            >
              <Paperclip size={16} />
            </button>
          </>
        )}
        <input
          type="text"
          className="community-input"
          placeholder="اكتب رسالة أو شغل اغنية..."
          value={draft}
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          disabled={sending}
        />
        <button
          type="submit"
          className="btn-primary community-send-btn"
          disabled={sending || !draft.trim()}
        >
          <Send size={15} />
          إرسال
        </button>
      </form>
    </>
  );

  const activeRoomTitle =
    section === 'public'
      ? '🌍 الشات العام'
      : section === 'study'
        ? '📚 غرف المذاكرة (مع AI + فيديو) 🎓'
        : section === 'reels'
          ? '🎬 ريلز شات إيجي'
          : section === 'groups'
            ? '👨‍👩‍👧‍👦 المجموعات (صوت وفيديو + AI)'
            : section === 'voice'
              ? `${VOICE_ROOMS.find((v) => v.id === voiceRoom)?.label || '🎙️ غرفة صوتية'}`
              : section === 'friends'
                ? activeFriendChat
                  ? `💬 ${activeFriendName}`
                  : '👥 الأصدقاء'
                : section === 'match'
                  ? matchStatus === 'matched'
                    ? `🎲 ${partnerName || 'شات ثنائي'}`
                    : '🎲 ماتشميكنج (2 بس)'
                  : `${GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || '🎮 جيمنج'}`;

  const canShowChatTools =
    Boolean(user) &&
    section !== 'voice' &&
    section !== 'study' &&
    section !== 'groups' &&
    section !== 'reels' &&
    (section === 'public' ||
      section === 'gaming' ||
      (section === 'match' && matchStatus === 'matched') ||
      (section === 'friends' && Boolean(activeFriendChat)));

  return (
    <div className="community-fullscreen-backdrop">
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
      {(section === 'public' || section === 'gaming') && roomMusic && !isMusicLocallyClosed && (
        <iframe
          key={musicTrackKey}
          className="community-music-hidden-audio"
          src={`https://www.youtube.com/embed/${roomMusic.videoId}?autoplay=1&rel=0&playsinline=1`}
          title="Room Audio"
          allow="autoplay; encrypted-media"
        />
      )}
      <div
        className={`community-chat-modal ${mobileMenuOpen ? 'mobile-menu-open' : 'mobile-room-open'} ${section === 'reels' && !mobileMenuOpen ? 'reels-immersive' : ''}`}
      >
        {/* Top Full-Screen App Header */}
        <header className="community-app-header">
          <div className="community-app-brand">
            <button
              type="button"
              className="community-back-btn desktop-only-back"
              onClick={onClose}
              aria-label="رجوع لشات إيجي"
            >
              <ArrowRight size={17} />
              <span>رجوع</span>
            </button>
            <button
              type="button"
              className="community-mobile-menu-btn"
              onClick={() => (mobileMenuOpen ? onClose() : setMobileMenuOpen(true))}
              aria-label={mobileMenuOpen ? 'رجوع لشات إيجي' : 'القائمة'}
            >
              {mobileMenuOpen ? <ArrowRight size={16} /> : <Menu size={16} />}
              <span>{mobileMenuOpen ? 'رجوع' : 'القائمة'}</span>
            </button>
            <div className="community-app-title-wrap">
              <h3 className="community-header-title">
                {mobileMenuOpen ? 'شات المجتمع أونلاين' : activeRoomTitle}
              </h3>
            </div>
          </div>

          <div className="community-header-actions">
            {canShowChatTools && (
              <>
                <button
                  type="button"
                  className={`community-top-tool-btn games ${gamesOpen ? 'active' : ''}`}
                  onClick={() => setGamesOpen((v) => !v)}
                  title="ألعاب الشات أونلاين"
                >
                  <Gamepad2 size={15} />
                  <span className="tool-label">ألعاب</span>
                </button>
                <button
                  type="button"
                  className="community-top-tool-btn ai"
                  disabled={aiBusy}
                  onClick={() => summonAiInRoom(draft.trim())}
                  title="استدعي شات إيجي يرد معاكم"
                >
                  <Bot size={15} />
                  <span className="tool-label">{aiBusy ? '...' : 'AI'}</span>
                </button>
              </>
            )}
            {(section === 'public' || section === 'gaming') && roomMusic && (
              <button
                type="button"
                className={`community-music-toggle-btn ${isMusicLocallyClosed ? 'muted' : 'playing'}`}
                onClick={() =>
                  setDismissedMusicKey(isMusicLocallyClosed ? '' : musicTrackKey)
                }
                title={
                  isMusicLocallyClosed
                    ? 'تشغيل الأغنية عندي'
                    : 'اقفل الأغنية عندي بس (هتفضل شغالة عند الباقي)'
                }
              >
                {isMusicLocallyClosed ? <Music size={14} /> : <VolumeX size={14} />}
                <span className="tool-label">
                  {isMusicLocallyClosed ? 'تشغيل' : 'إغلاق الصوت'}
                </span>
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Full-Screen Mobile Rooms Lobby Menu (shown outside chat so chat stays HUGE!) */}
        <div className="community-mobile-lobby">
          <div className="mobile-lobby-section">
            <div className="mobile-lobby-label">الأقسام الرئيسية</div>
            <div className="mobile-lobby-grid">
              <button
                type="button"
                className="mobile-lobby-card accent-red"
                onClick={() => openSection('reels')}
              >
                <Film size={22} />
                <strong>🎬 ريلز شات إيجي (فيديوهات قصيرة لايف)</strong>
                <span>اتفرج وانشر ريلز وتفاعل لايك وكومنت مع الناس!</span>
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-green"
                onClick={() => openSection('public')}
              >
                <Globe size={22} />
                <strong>
                  الشات العام
                  {unreadPublic > 0 && (
                    <span className="chat-unread-badge">{formatUnreadBadge(unreadPublic)}</span>
                  )}
                </strong>
                <span>كل الناس أونلاين</span>
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-purple"
                onClick={() => openSection('voice', { voiceRoom: 'lounge' })}
              >
                <Headphones size={22} />
                <strong>غرف صوتية بس 🎙️</strong>
                <span>كلام صوتي لايف</span>
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-blue"
                onClick={() => openSection('friends')}
              >
                <UserCheck size={22} />
                <strong>
                  الأصدقاء 📞
                  {(incomingRequests.length + totalUnreadFriends) > 0 && (
                    <span className="chat-unread-badge">
                      {formatUnreadBadge(incomingRequests.length + totalUnreadFriends)}
                    </span>
                  )}
                </strong>
                <span>شات خاص ومكالمات</span>
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-amber"
                onClick={() => openSection('match')}
              >
                <Shuffle size={22} />
                <strong>ماتشميكنج (2 بس)</strong>
                <span>تعرّف على حد عشوائي</span>
                {waitingMatchCount > 0 && section !== 'match' && <span className="chat-unread-badge">{formatUnreadBadge(waitingMatchCount)}</span>}
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-emerald"
                onClick={() => openSection('study')}
              >
                <BookOpen size={22} />
                <strong>📚 غرف المذاكرة (مع AI + فيديو) 🎓</strong>
                <span>ذاكر مع صاحبك في نفس الشات — ارفع المحاضرة وشات إيجي يشرحهالكم سلايد سلايد!</span>
              </button>
              <button
                type="button"
                className="mobile-lobby-card accent-pink"
                onClick={() => openSection('groups')}
              >
                <Users size={22} />
                <strong>👨‍👩‍👧‍👦 المجموعات (صوت + فيديو جماعي + AI)</strong>
                <span>اعمل مجموعة مع أصحابك بكود دعوة واتكلموا صوت وفيديو مع شات إيجي!</span>
              </button>
            </div>
          </div>

          <div className="mobile-lobby-section">
            <div className="mobile-lobby-label big-group-title">🎙️ الغرف الصوتية</div>
            <div className="mobile-lobby-pills">
              {VOICE_ROOMS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="mobile-lobby-pill voice"
                  onClick={() => openSection('voice', { voiceRoom: v.id })}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {friendChats.length > 0 && (
            <div className="mobile-lobby-section">
              <div className="mobile-lobby-label big-group-title">👥 الأصدقاء ({friendChats.length})</div>
              <div className="mobile-lobby-pills">
                {friendChats.map((fc) => {
                  const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                  const otherName = fc.participantNames?.[otherId] || 'صديق';
                  const unreadN = Number(unreadByFriend[fc.id] || 0);
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      className={`mobile-lobby-pill ${unreadN > 0 ? 'has-unread' : ''}`}
                      onClick={() => openSection('friends', { friendChatId: fc.id })}
                    >
                      💬 {otherName}
                      {unreadN > 0 && (
                        <span className="chat-unread-badge">{formatUnreadBadge(unreadN)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mobile-lobby-section">
            <div className="mobile-lobby-label big-group-title">🎮 غرف الجيمنج ({GAMING_ROOMS.length} لعبة)</div>
            <div className="mobile-lobby-pills">
              {GAMING_ROOMS.map((g) => {
                const gUnread = Number(unreadByGaming[g.id] || 0);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`mobile-lobby-pill ${gUnread > 0 ? 'has-unread' : ''}`}
                    onClick={() => openSection('gaming', { gamingRoom: g.id })}
                  >
                    {g.label}
                    {gUnread > 0 && (
                      <span className="chat-unread-badge">{formatUnreadBadge(gUnread)}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Full-Screen App Body: Desktop Sidebar + Main Chat Stage */}
        <div className="community-app-body">
          <aside className="community-sidebar">
            <div className="community-sidebar-section">
              <div className="community-sidebar-label big-group-title">💬 الغرف والشات</div>
              <button
                type="button"
                className={`community-channel-btn ${section === 'study' ? 'active' : ''}`}
                onClick={() => openSection('study')}
              >
                <BookOpen size={16} color="#34d399" />
                <span>غرف المذاكرة (AI + فيديو) 🎓</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'reels' ? 'active' : ''}`}
                onClick={() => openSection('reels')}
              >
                <Film size={16} color="#fb7185" />
                <span>ريلز شات إيجي 🎬</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'public' ? 'active' : ''}`}
                onClick={() => openSection('public')}
              >
                <Globe size={16} />
                <span>الشات العام</span>
                {unreadPublic > 0 && (
                  <span className="chat-unread-badge">{formatUnreadBadge(unreadPublic)}</span>
                )}
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'groups' ? 'active' : ''}`}
                onClick={() => openSection('groups')}
              >
                <Users size={16} color="#f472b6" />
                <span>المجموعات (فيديو + AI) 📹</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'voice' ? 'active' : ''}`}
                onClick={() => openSection('voice', { voiceRoom: 'lounge' })}
              >
                <Headphones size={16} color="#c084fc" />
                <span>غرف صوتية بس 🎙️</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'friends' ? 'active' : ''}`}
                onClick={() => openSection('friends')}
              >
                <UserCheck size={16} />
                <span>الأصدقاء والمكالمات 📞</span>
                {(incomingRequests.length + totalUnreadFriends) > 0 && (
                  <span className="chat-unread-badge">
                    {formatUnreadBadge(incomingRequests.length + totalUnreadFriends)}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'match' ? 'active' : ''}`}
                onClick={() => openSection('match')}
              >
                <Shuffle size={16} />
                <span>ماتشميكنج (2 بس)</span>
                {waitingMatchCount > 0 && section !== 'match' && <span className="chat-unread-badge">{formatUnreadBadge(waitingMatchCount)}</span>}
              </button>
            </div>

            <div className="community-sidebar-section">
              <div className="community-sidebar-label big-group-title">🎙️ الغرف الصوتية</div>
              {VOICE_ROOMS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`community-channel-btn ${section === 'voice' && voiceRoom === v.id ? 'active' : ''}`}
                  onClick={() => openSection('voice', { voiceRoom: v.id })}
                >
                  <span>{v.label}</span>
                </button>
              ))}
            </div>

            {friendChats.length > 0 && (
              <div className="community-sidebar-section">
                <div className="community-sidebar-label big-group-title">👥 الأصدقاء ({friendChats.length})</div>
                {friendChats.map((fc) => {
                  const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                  const otherName = fc.participantNames?.[otherId] || 'صديق';
                  const last = friendLastMsgs[fc.id];
                  const unreadN = Number(unreadByFriend[fc.id] || 0);
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      className={`community-channel-btn ${section === 'friends' && activeFriendChatId === fc.id ? 'active' : ''}`}
                      onClick={() => openSection('friends', { friendChatId: fc.id })}
                    >
                      <Phone size={14} color={unreadN > 0 ? '#4ade80' : '#34d399'} />
                      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', overflow: 'hidden', flex: 1 }}>
                        <span>{otherName}</span>
                        {last?.text && (
                          <small className="sidebar-friend-preview">{last.text.slice(0, 26)}</small>
                        )}
                      </span>
                      {unreadN > 0 && (
                        <span className="chat-unread-badge">{formatUnreadBadge(unreadN)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="community-sidebar-section">
              <div className="community-sidebar-label big-group-title">
                🎮 غرف الجيمنج ({GAMING_ROOMS.length} لعبة)
              </div>
              {GAMING_ROOMS.map((g) => {
                const gUnread = Number(unreadByGaming[g.id] || 0);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`community-channel-btn ${section === 'gaming' && gamingRoom === g.id ? 'active' : ''}`}
                    onClick={() => openSection('gaming', { gamingRoom: g.id })}
                  >
                    <span style={{ flex: 1, textAlign: 'right' }}>{g.label}</span>
                    {gUnread > 0 && (
                      <span className="chat-unread-badge">{formatUnreadBadge(gUnread)}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          <main className={`community-main-stage ${section === 'reels' ? 'reels-fullscreen-stage' : ''}`}>
            <div className="community-stage-banner">
              <span>{activeRoomTitle}</span>
              <span className="community-stage-hint">اضغط "+ إضافة صديق" جنب أي اسم عشان تضيفه وتتصل بيه 📞</span>
            </div>

            {!user ? (
              <div className="community-guest-gate">
                <Users size={44} color="#34d399" />
                <h4>ادخل اتكلم أونلاين مع الناس والـ AI! 🌍💬</h4>
                <p>
                  سجّل بحساب Google في ثانية واحدة عشان تدخل الريلز، الشات العام، المجموعات، الغرف الصوتية، وتضيف أصدقاء وتتصل بيهم صوتياً!
                </p>
                <button type="button" className="btn-primary" onClick={() => onSignIn?.()}>
                  <LogIn size={16} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                  سجّل بحساب Google وادخل الشات
                </button>
              </div>
            ) : section === 'reels' ? (
              <ErrorBoundary mode="reel">
              <ReelsPanel
                key={`reels-${sectionResetKey}`}
                user={user}
                isOwner={isOwner}
                buildApiHeaders={buildApiHeaders}
                onBack={onClose}
              />
              </ErrorBoundary>
            ) : section === 'gaming' && gamingHubOpen ? (
              <GamingHubPanel
                unreadByRoom={unreadByGaming}
                avatarsByUid={avatarsByUid}
                friends={friendChats
                  .map((fc) => {
                    const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                    if (!otherId) return null;
                    return {
                      uid: otherId,
                      name: fc.participantNames?.[otherId] || 'صديق',
                      photo: fc.participantPhotos?.[otherId] || ''
                    };
                  })
                  .filter(Boolean)}
                onSelectGame={(roomId) => openSection('gaming', { gamingRoom: roomId })}
                onOpenTournaments={() => {
                  openSection('public');
                  setGamesOpen(true);
                }}
                onOpenFriends={() => openSection('friends')}
                onBack={onClose}
              />
            ) : section === 'study' || section === 'groups' ? (
              <GroupChatPanel
                key={`${section}-${sectionResetKey}`}
                studyOnly={section === 'study'}
                user={user}
                isOwner={isOwner}
                buildApiHeaders={buildApiHeaders}
                friendsList={friendChats
                  .map((fc) => {
                    const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                    if (!otherId) return null;
                    return {
                      uid: otherId,
                      name: fc.participantNames?.[otherId] || 'صديق'
                    };
                  })
                  .filter(Boolean)}
              />
            ) : section === 'voice' ? (
              <VoiceRoomsPanel
                key={`voice-${sectionResetKey}`}
                user={user}
                activeRoomId={voiceRoom}
                onSelectRoom={setVoiceRoom}
              />
            ) : section === 'friends' ? (
              <>
                {/* Incoming Friend Requests Bar */}
                {incomingRequests.length > 0 && (
                  <div className="community-requests-box">
                    <div className="community-requests-title">
                      🔔 طلبات صداقة واردة ({incomingRequests.length})
                    </div>
                    {incomingRequests.map((req) => (
                      <div key={req.id} className="community-request-row">
                        <span>
                          <strong>{req.fromName}</strong> عايز يضيفك كصديق
                        </span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="community-match-action accept"
                            onClick={() => acceptFriendRequest(req)}
                          >
                            <Check size={13} /> قبول
                          </button>
                          <button
                            type="button"
                            className="community-match-action danger"
                            onClick={() => rejectFriendRequest(req)}
                          >
                            <X size={13} /> رفض
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {!activeFriendChat ? (
                  friendChats.length > 0 ? (
                    <div className="friends-inbox-list">
                      <div className="friends-inbox-header">
                        <h3 className="big-group-title" style={{ margin: 0 }}>👥 قائمة أصدقائك ({friendChats.length})</h3>
                        <span>اضغط على أي صديق عشان تدخل الشات والمكالمة 📞📹</span>
                      </div>
                      {friendChats
                        .slice()
                        .sort((a, b) => (friendLastMsgs[b.id]?.createdAt || b.createdAt || 0) - (friendLastMsgs[a.id]?.createdAt || a.createdAt || 0))
                        .map((fc) => {
                          const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                          const otherName = fc.participantNames?.[otherId] || 'صديق';
                          const last = friendLastMsgs[fc.id];
                          const unreadN = Number(unreadByFriend[fc.id] || 0);
                          return (
                            <div
                              key={fc.id}
                              className={`friend-inbox-row ${unreadN > 0 ? 'unread' : ''}`}
                              onClick={() => setActiveFriendChatId(fc.id)}
                              role="button"
                              tabIndex={0}
                            >
                              <button
                                type="button"
                                className="community-avatar-btn"
                                title={`عرض بروفايل ${otherName}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (otherId) {
                                    setViewingProfile({ uid: otherId, name: otherName, photo: '' });
                                  }
                                }}
                              >
                                {avatarsByUid[otherId] ? (
                                  <img
                                    src={avatarsByUid[otherId]}
                                    alt=""
                                    className="community-avatar"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="community-avatar community-avatar-fallback">
                                    {String(otherName).slice(0, 1)}
                                  </div>
                                )}
                              </button>
                              <div className="friend-inbox-body">
                                <div className="friend-inbox-top">
                                  <strong>{otherName}</strong>
                                  <span className="friend-inbox-time">
                                    {last?.createdAt ? formatTime(last.createdAt) : ''}
                                  </span>
                                </div>
                                <div className="friend-inbox-preview-row">
                                  <span className="friend-inbox-preview">
                                    {last?.text
                                      ? `${last.senderId === user?.uid ? 'أنت: ' : ''}${last.text.slice(0, 68)}`
                                      : 'اضغط لبدء المحادثة أو المكالمة...'}
                                  </span>
                                  {unreadN > 0 && (
                                    <span className="chat-unread-badge">{formatUnreadBadge(unreadN)}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <div className="community-guest-gate">
                      <UserPlus size={46} color="#34d399" />
                      <h4>قائمة أصدقائك فاضية لسه 👥</h4>
                      <p>
                        ادخل <strong>الشات العام</strong> أو <strong>غرف الجيمنج</strong> أو <strong>الماتشميكنج</strong> واضغط زرار <strong>"+ إضافة صديق"</strong> جنب أي شخص — أول ما يقبل هتتكلموا هنا لوحدكم في أي وقت وتقدروا تعملوا مكالمات صوت وفيديو 📞📹!
                      </p>
                      <button type="button" className="btn-primary" onClick={() => setSection('public')}>
                        <Globe size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                        روح الشات العام وتعرّف على ناس
                      </button>
                    </div>
                  )
                ) : (
                  <>
                    {/* Active Friend Header + Real-Time WebRTC Voice & Video Call Bar */}
                    <div className={`community-call-bar ${callState !== 'idle' ? 'active-call' : ''}`}>
                      <div className="community-call-info">
                        <button
                          type="button"
                          className="community-match-action"
                          onClick={() => setActiveFriendChatId('')}
                          title="رجوع لقائمة الأصدقاء"
                        >
                          ← الأصدقاء
                        </button>
                        {callState === 'ringing_in' ? (
                          <>
                            <PhoneIncoming size={18} color="#34d399" className="pulse-icon" />
                            <span>
                              مكالمة صوتية واردة من <strong>{callDoc?.callerName || activeFriendName}</strong>...
                            </span>
                          </>
                        ) : callState === 'calling' ? (
                          <>
                            <PhoneCall size={18} color="#38bdf8" className="pulse-icon" />
                            <span>
                              جاري الاتصال بـ <strong>{activeFriendName}</strong>... 🔔
                            </span>
                          </>
                        ) : callState === 'connected' ? (
                          <>
                            <PhoneCall size={18} color="#34d399" />
                            <span>
                              {rtcIceState === 'connected'
                                ? `الصوت شغال 🔊 مع ${activeFriendName}`
                                : rtcIceState === 'failed'
                                  ? `الشبكة بتعيد الربط... 🔄`
                                  : `جاري توصيل الصوت مع ${activeFriendName}... 🔄`}{' '}
                              • {formatDuration(callSeconds)}
                            </span>
                          </>
                        ) : (
                          <span>
                            💬 شات خاص مع صديقك <strong>{activeFriendName}</strong>
                          </span>
                        )}
                      </div>

                      <div className="community-call-actions">
                        <button
                          type="button"
                          className={`community-match-action ${friendWatchPartyOpen ? 'accept' : ''}`}
                          onClick={() => setFriendWatchPartyOpen((v) => !v)}
                          title="اتفرجوا على الريلز سوا لايف!"
                        >
                          <Film size={13} />
                          <span>ريلز سوا 🎬</span>
                        </button>
                        {callState === 'idle' && (
                          <>
                            <button
                              type="button"
                              className="community-call-btn start"
                              onClick={() => startVoiceCall(false)}
                              title="ابدأ مكالمة صوتية أونلاين"
                            >
                              <Phone size={14} />
                              <span>مكالمة صوتية 📞</span>
                            </button>
                            <button
                              type="button"
                              className="community-call-btn screen"
                              onClick={() => startVoiceCall(true)}
                              title="ابدأ مكالمة فيديو مباشرة مع صديقك"
                            >
                              <Video size={14} />
                              <span>فيديو كول 📹</span>
                            </button>
                          </>
                        )}
                        {callState === 'ringing_in' && (
                          <>
                            <button
                              type="button"
                              className="community-call-btn start"
                              onClick={() => answerVoiceCall(false)}
                            >
                              <PhoneCall size={14} />
                              <span>رد صوت</span>
                            </button>
                            <button
                              type="button"
                              className="community-call-btn screen"
                              onClick={() => answerVoiceCall(true)}
                            >
                              <Video size={14} />
                              <span>رد فيديو 📹</span>
                            </button>
                            <button
                              type="button"
                              className="community-call-btn hangup"
                              onClick={endVoiceCall}
                            >
                              <PhoneOff size={14} />
                              <span>رفض</span>
                            </button>
                          </>
                        )}
                        {(callState === 'calling' || callState === 'connected') && (
                          <>
                            {audioBlocked && (
                              <button
                                type="button"
                                className="community-call-btn start"
                                onClick={forcePlayRemoteAudio}
                              >
                                <span>🔊 تشغيل السماعة</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className={`community-call-btn ${micMuted ? 'muted' : ''}`}
                              onClick={toggleMute}
                              title={micMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                            >
                              {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
                              <span>{micMuted ? 'مكتوم' : 'الميكروفون'}</span>
                            </button>
                            <button
                              type="button"
                              className={`community-call-btn ${isCallCameraOn ? 'screen-active' : 'screen'}`}
                              onClick={toggleCallCamera}
                              title={isCallCameraOn ? 'إغلاق الكاميرا' : 'فتح الكاميرا'}
                            >
                              {isCallCameraOn ? <VideoOff size={14} /> : <Video size={14} />}
                              <span>{isCallCameraOn ? 'قفل الكاميرا' : 'كاميرا 📹'}</span>
                            </button>
                            {callState === 'connected' && (
                              <button
                                type="button"
                                className={`community-call-btn ${isCallSharingScreen ? 'screen-active' : 'screen'}`}
                                onClick={isCallSharingScreen ? stopCallScreenShare : startCallScreenShare}
                                title="شارك شاشتك وأنت بتتكلم (صوتك شغال حتى بره التطبيق)"
                              >
                                {isCallSharingScreen ? <MonitorOff size={14} /> : <Monitor size={14} />}
                                <span>{isCallSharingScreen ? 'إيقاف الشاشة' : 'مشاركة الشاشة'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="community-call-btn hangup"
                              onClick={endVoiceCall}
                            >
                              <PhoneOff size={14} />
                              <span>إنهاء</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {renderCallScreenStage()}
                    <WatchReelsTogether
                      user={user}
                      isOwner={isOwner}
                      collectionName="friendChats"
                      docId={activeFriendChatId}
                      forceOpen={friendWatchPartyOpen}
                      onCloseLocal={() => setFriendWatchPartyOpen(false)}
                    />
                    {renderMessagesArea()}
                  </>
                )}
              </>
            ) : section === 'match' && matchStatus !== 'matched' ? (
              <div className="community-guest-gate">
                <Shuffle size={48} color="#67e8f9" className={matchStatus === 'searching' ? 'spin-slow' : ''} />
                <h4>
                  {matchStatus === 'searching'
                    ? 'جاري البحث عن شخص أونلاين دلوقتي... 🔍'
                    : 'شات ماتشميكنج ثنائي (2 بس مع بعض!) 🎲'}
                </h4>
                <p>
                  {matchStatus === 'searching'
                    ? 'أول ما شخص تاني يضغط بحث، هتدخلوا سوا في غرفة خاصة بيكم إنتوا الاتنين بس — وتقدروا تتصلوا صوتياً 📞 أو تضيفوا بعض أصدقاء!'
                    : 'اضغط بحث وهندخّلك في شات خاص 1 ضد 1 مع شخص عشوائي أونلاين — وتقدروا تتكلموا مكالمة صوتية 📞 وتضيفوا بعض في قائمة الأصدقاء!'}
                </p>
                {errorMsg && <div className="community-error">{errorMsg}</div>}
                {matchStatus === 'searching' ? (
                  <button type="button" className="btn-secondary" onClick={() => leaveMatch(false)}>
                    إلغاء البحث
                  </button>
                ) : (
                  <button type="button" className="btn-primary" onClick={startMatchmaking}>
                    <Shuffle size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                    ابحث عن شخص أونلاين الآن 🔍
                  </button>
                )}
              </div>
            ) : (
              <>
                {section === 'match' && matchStatus === 'matched' && (
                  <>
                    <div className="community-match-bar">
                      <span>
                        💬 شات خاص مع: <strong>{partnerName || 'مستخدم أونلاين'}</strong> (2 فقط)
                      </span>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {partnerUid && !friendUidSet.has(partnerUid) && (
                          <button
                            type="button"
                            className="community-match-action accept"
                            disabled={Boolean(sentRequestUids[partnerUid])}
                            onClick={() => sendFriendRequest(partnerUid, partnerName)}
                          >
                            <UserPlus size={12} />
                            {sentRequestUids[partnerUid] ? 'تم الإرسال' : 'إضافة صديق'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="community-match-action"
                          onClick={() => leaveMatch(true)}
                        >
                          <RefreshCw size={12} /> حد تاني
                        </button>
                        <button
                          type="button"
                          className="community-match-action danger"
                          onClick={() => leaveMatch(false)}
                        >
                          إنهاء
                        </button>
                      </div>
                    </div>

                    {/* Real-Time WebRTC Voice Call Bar inside 1v1 Matchmaking */}
                    <div className={`community-call-bar ${callState !== 'idle' ? 'active-call' : ''}`}>
                      <div className="community-call-info">
                        {callState === 'ringing_in' ? (
                          <>
                            <PhoneIncoming size={18} color="#34d399" className="pulse-icon" />
                            <span>
                              مكالمة صوتية واردة من <strong>{callDoc?.callerName || partnerName}</strong>...
                            </span>
                          </>
                        ) : callState === 'calling' ? (
                          <>
                            <PhoneCall size={18} color="#38bdf8" className="pulse-icon" />
                            <span>
                              جاري الاتصال بـ <strong>{partnerName}</strong>... 🔔
                            </span>
                          </>
                        ) : callState === 'connected' ? (
                          <>
                            <PhoneCall size={18} color="#34d399" />
                            <span>
                              {rtcIceState === 'connected'
                                ? `الصوت شغال 🔊 مع ${partnerName}`
                                : rtcIceState === 'failed'
                                  ? `الشبكة بتعيد الربط... 🔄`
                                  : `جاري توصيل الصوت مع ${partnerName}... 🔄`}{' '}
                              • {formatDuration(callSeconds)}
                            </span>
                          </>
                        ) : (
                          <span>
                            🎙️ تقدر تعمل مكالمة صوتية لايف مع <strong>{partnerName || 'شريكك'}</strong>
                          </span>
                        )}
                      </div>

                      <div className="community-call-actions">
                        {callState === 'idle' && (
                          <button
                            type="button"
                            className="community-call-btn start"
                            onClick={startVoiceCall}
                            title="ابدأ مكالمة صوتية أونلاين"
                          >
                            <Phone size={14} />
                            <span>مكالمة صوتية 📞</span>
                          </button>
                        )}
                        {callState === 'ringing_in' && (
                          <>
                            <button
                              type="button"
                              className="community-call-btn start"
                              onClick={answerVoiceCall}
                            >
                              <PhoneCall size={14} />
                              <span>رد على المكالمة</span>
                            </button>
                            <button
                              type="button"
                              className="community-call-btn hangup"
                              onClick={endVoiceCall}
                            >
                              <PhoneOff size={14} />
                              <span>رفض</span>
                            </button>
                          </>
                        )}
                        {(callState === 'calling' || callState === 'connected') && (
                          <>
                            {audioBlocked && (
                              <button
                                type="button"
                                className="community-call-btn start"
                                onClick={forcePlayRemoteAudio}
                              >
                                <span>🔊 تشغيل السماعة</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className={`community-call-btn ${micMuted ? 'muted' : ''}`}
                              onClick={toggleMute}
                              title={micMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                            >
                              {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
                              <span>{micMuted ? 'مكتوم' : 'الميكروفون'}</span>
                            </button>
                            {callState === 'connected' && (
                              <button
                                type="button"
                                className={`community-call-btn ${isCallSharingScreen ? 'screen-active' : 'screen'}`}
                                onClick={isCallSharingScreen ? stopCallScreenShare : startCallScreenShare}
                                title="شارك شاشتك وأنت بتتكلم (صوتك شغال حتى بره التطبيق)"
                              >
                                {isCallSharingScreen ? <MonitorOff size={14} /> : <Monitor size={14} />}
                                <span>{isCallSharingScreen ? 'إيقاف الشاشة' : 'مشاركة الشاشة'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="community-call-btn hangup"
                              onClick={endVoiceCall}
                            >
                              <PhoneOff size={14} />
                              <span>إنهاء</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {renderCallScreenStage()}
                  </>
                )}
                {(section === 'public' || section === 'gaming') && waitingMatchCount > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      margin: '8px 12px 4px',
                      padding: '9px 14px',
                      borderRadius: 14,
                      background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(6, 182, 212, 0.2))',
                      border: '1px solid rgba(52, 211, 153, 0.55)',
                      boxShadow: '0 6px 20px rgba(16, 185, 129, 0.18)'
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 800, color: '#ecfdf5' }}>
                      🎲 {waitingMatchCount > 1 ? `فيه ${waitingMatchCount} أشخاص بيدوروا` : 'فيه شخص بيدور'} على ماتشميكنج دلوقتي!
                    </span>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '6px 14px', fontSize: 12.5 }}
                      onClick={() => {
                        openSection('match');
                        setTimeout(() => startMatchmaking(), 120);
                      }}
                    >
                      ادخل معاه فوراً 🔥
                    </button>
                  </div>
                )}
                {renderMessagesArea()}
              </>
            )}
          </main>
        </div>
      </div>

      {viewingProfile && (
        <ProfileModal
          user={user}
          isOwner={isOwner}
          targetUid={viewingProfile.uid}
          fallbackName={viewingProfile.name}
          fallbackPhoto={viewingProfile.photo}
          onClose={() => setViewingProfile(null)}
          onOpenReelsUpload={() => {
            setViewingProfile(null);
            openSection('reels');
          }}
        />
      )}
    </div>
  );
}
