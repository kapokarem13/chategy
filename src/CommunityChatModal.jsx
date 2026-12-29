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
  Bot,
  Check,
  Crown,
  Gamepad2,
  Globe,
  LogIn,
  Mic,
  MicOff,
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
  X
} from 'lucide-react';
import { db } from './firebase';

const GAMING_ROOMS = [
  { id: 'gta5', label: '🚗 GTA 5' },
  { id: 'fortnite', label: '🪂 فورتنايت' },
  { id: 'rocket', label: '⚽ روكيت ليج' },
  { id: 'efootball', label: '🏟️ إيفوتبول' },
  { id: 'fifa', label: '🎮 فيفا' },
  { id: 'pubg', label: '🔫 ببجي موبايل' },
  { id: 'roblox', label: '🧱 روبلوكس' }
];

const QUICK_EMOJIS = ['😂', '🔥', '❤️', '👏', '🎮', '😎', '👑', '🇪🇬'];

const RTC_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
  ]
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

export default function CommunityChatModal({ user, isOwner, onSignIn, onClose, buildApiHeaders }) {
  // Top-level mode: 'public' | 'friends' | 'match' | 'gaming'
  const [section, setSection] = useState('public');
  const [gamingRoom, setGamingRoom] = useState('gta5');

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

  // WebRTC Voice Call state (for activeFriendChatId)
  const [callDoc, setCallDoc] = useState(null);
  const [callState, setCallState] = useState('idle'); // 'idle' | 'calling' | 'ringing_in' | 'connected'
  const [micMuted, setMicMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const iceUnsubsRef = useRef([]);
  const remoteDescSetRef = useRef(false);
  const pendingIceRef = useRef([]);

  // Shared composer & AI summon state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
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
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    remoteDescSetRef.current = false;
    pendingIceRef.current = [];
    setMicMuted(false);
    setCallSeconds(0);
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

  // 5. Live WebRTC Call Signaling listener on activeFriendChatId
  useEffect(() => {
    if (!user || !activeFriendChatId) {
      setCallDoc(null);
      setCallState('idle');
      cleanupRtc();
      return undefined;
    }

    const callRef = doc(db, 'friendChats', activeFriendChatId, 'calls', 'active');
    const unsub = onSnapshot(callRef, async (snap) => {
      if (!snap.exists()) {
        setCallDoc(null);
        if (callState !== 'idle') {
          cleanupRtc();
          setCallState('idle');
        }
        return;
      }

      const data = snap.data();
      setCallDoc(data);

      // Stale call older than 2 minutes
      const isFresh = Date.now() - (data.updatedAt || 0) < 120000;

      if (data.status === 'ended' || !isFresh) {
        if (pcRef.current || callState !== 'idle') {
          cleanupRtc();
          setCallState('idle');
        }
        return;
      }

      if (data.status === 'ringing') {
        if (data.callerUid === user.uid) {
          setCallState('calling');
        } else {
          setCallState('ringing_in');
        }
      } else if (data.status === 'connected') {
        setCallState('connected');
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
          } catch (err) {
            console.warn('Error applying remote answer:', err);
          }
        }
      }
    });

    return () => {
      unsub();
      cleanupRtc();
      setCallState('idle');
    };
  }, [user, activeFriendChatId]);

  const clearCandidatesCollection = async (chatId, subName) => {
    try {
      const snap = await getDocs(collection(db, 'friendChats', chatId, 'calls', 'active', subName));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch {
      // ignore
    }
  };

  const startVoiceCall = async () => {
    if (!user || !activeFriendChatId) return;
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      cleanupRtc();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteAudioRef.current && event.streams[0]) {
          remoteAudioRef.current.srcObject = event.streams[0];
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      await clearCandidatesCollection(activeFriendChatId, 'callerCandidates');
      await clearCandidatesCollection(activeFriendChatId, 'calleeCandidates');

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const callRef = doc(db, 'friendChats', activeFriendChatId, 'calls', 'active');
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
      setCallState('calling');

      pc.onicecandidate = async (event) => {
        if (!event.candidate) return;
        try {
          await addDoc(collection(db, 'friendChats', activeFriendChatId, 'calls', 'active', 'callerCandidates'), {
            candidate: String(event.candidate.candidate || '').slice(0, 2000),
            sdpMid: String(event.candidate.sdpMid || '').slice(0, 100),
            sdpMLineIndex: Number.isInteger(event.candidate.sdpMLineIndex) ? event.candidate.sdpMLineIndex : 0,
            senderUid: user.uid,
            createdAt: Date.now()
          });
        } catch {
          // ignore
        }
      };

      const unsubCalleeIce = onSnapshot(
        collection(db, 'friendChats', activeFriendChatId, 'calls', 'active', 'calleeCandidates'),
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
      setCallState('idle');
      setErrorMsg('اسمح بالوصول للميكروفون عشان تبدأ المكالمة الصوتية 🎤');
    }
  };

  const answerVoiceCall = async () => {
    if (!user || !activeFriendChatId || !callDoc?.offerSdp) return;
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      cleanupRtc();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteAudioRef.current && event.streams[0]) {
          remoteAudioRef.current.srcObject = event.streams[0];
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onicecandidate = async (event) => {
        if (!event.candidate) return;
        try {
          await addDoc(collection(db, 'friendChats', activeFriendChatId, 'calls', 'active', 'calleeCandidates'), {
            candidate: String(event.candidate.candidate || '').slice(0, 2000),
            sdpMid: String(event.candidate.sdpMid || '').slice(0, 100),
            sdpMLineIndex: Number.isInteger(event.candidate.sdpMLineIndex) ? event.candidate.sdpMLineIndex : 0,
            senderUid: user.uid,
            createdAt: Date.now()
          });
        } catch {
          // ignore
        }
      };

      const offer = JSON.parse(callDoc.offerSdp);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      remoteDescSetRef.current = true;

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const callRef = doc(db, 'friendChats', activeFriendChatId, 'calls', 'active');
      await updateDoc(callRef, {
        status: 'connected',
        answerSdp: JSON.stringify(answer),
        updatedAt: Date.now()
      });
      setCallState('connected');

      const unsubCallerIce = onSnapshot(
        collection(db, 'friendChats', activeFriendChatId, 'calls', 'active', 'callerCandidates'),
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
    } catch (err) {
      console.warn('Voice call answer error:', err);
      cleanupRtc();
      setCallState('idle');
      setErrorMsg('اسمح بالوصول للميكروفون عشان ترد على المكالمة 🎤');
    }
  };

  const endVoiceCall = async () => {
    const chatId = activeFriendChatId;
    cleanupRtc();
    setCallState('idle');
    if (chatId) {
      try {
        const callRef = doc(db, 'friendChats', chatId, 'calls', 'active');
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

  // Summon ChatEGY AI inside Public, Gaming, 1v1 Match, or Friend chat!
  const summonAiInRoom = async (promptOverride = '') => {
    if (!user || aiBusy) return;
    if (section === 'match' && !activeMatchId) return;
    if (section === 'friends' && !activeFriendChatId) return;

    setAiBusy(true);
    setErrorMsg('');

    try {
      const roomLabel =
        section === 'match'
          ? `شات ماتشميكنج ثنائي (2 بس) مع ${partnerName}`
          : section === 'friends'
            ? `شات خاص بين أصدقاء مع ${activeFriendName}`
            : section === 'gaming'
              ? GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || gamingRoom
              : 'الشات العام';

      const recentContext = visibleMessages.slice(-6).map((m) => ({
        senderName: m.senderName,
        text: m.text
      }));

      const headers = buildApiHeaders ? await buildApiHeaders() : { 'Content-Type': 'application/json' };
      const resp = await fetch('/api/community-ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: promptOverride || draft.trim(),
          roomLabel,
          recentMessages: recentContext,
          callerName: user.displayName || 'صاحبي'
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'تعذر استدعاء شات إيجي حالياً');
      }

      const aiPayload = {
        senderId: user.uid,
        senderName: 'شات إيجي AI 🤖',
        senderPhoto: '',
        isOwner: false,
        isAi: true,
        text: String(data.reply).trim().slice(0, 500),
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

      if (/(@شات\s*ايجي|@شات\s*إيجي|@ai|يا\s*شات\s*ايجي|يا\s*شات\s*إيجي)/i.test(clean)) {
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

  const renderMessagesArea = () => (
    <>
      <div className="community-messages-list">
        {visibleMessages.length === 0 && (
          <div className="community-empty">
            مفيش رسايل هنا لسه — ابدأ الكلام أو اضغط <strong>استدعاء شات إيجي 🤖</strong> عشان يهزّر معاكم! 👋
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
              ) : m.senderPhoto ? (
                <img src={m.senderPhoto} alt="" className="community-avatar" referrerPolicy="no-referrer" />
              ) : (
                <div className="community-avatar community-avatar-fallback">
                  {String(m.senderName || 'م').slice(0, 1)}
                </div>
              )}
              <div className="community-bubble">
                <div className="community-bubble-head">
                  <span className="community-sender-name">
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
                <div className="community-bubble-text">{m.text}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {friendNotice && <div className="community-notice">{friendNotice}</div>}
      {errorMsg && <div className="community-error">{errorMsg}</div>}

      <div className="community-emoji-bar">
        {QUICK_EMOJIS.map((em) => (
          <button
            key={em}
            type="button"
            className="community-emoji-btn"
            onClick={() => setDraft((prev) => `${prev}${em}`)}
          >
            {em}
          </button>
        ))}
        <button
          type="button"
          className="community-summon-ai-btn"
          disabled={aiBusy}
          onClick={() => summonAiInRoom(draft.trim())}
          title="استدعي شات إيجي يرد معاكم في الشات"
        >
          <Bot size={14} />
          {aiBusy ? 'شات إيجي بيكتب...' : 'استدعاء شات إيجي 🤖'}
        </button>
      </div>

      <form className="community-composer" onSubmit={handleSend}>
        <input
          type="text"
          className="community-input"
          placeholder="اكتب رسالة (أو اكتب @شات إيجي عشان يرد معاكم)..."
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
      ? '🌍 الشات العام — كل الناس أونلاين'
      : section === 'friends'
        ? activeFriendChat
          ? `💬 شات خاص مع صديقك: ${activeFriendName}`
          : '👥 قائمة الأصدقاء وطلبات الصداقة'
        : section === 'match'
          ? matchStatus === 'matched'
            ? `🎲 شات خاص (2 بس) مع ${partnerName || 'مستخدم أونلاين'}`
            : '🎲 ماتشميكنج ثنائي (2 بس)'
          : `${GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || '🎮 غرفة جيمنج'}`;

  return (
    <div className="community-fullscreen-backdrop">
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
      <div className="community-chat-modal">
        {/* Top Full-Screen App Header */}
        <header className="community-app-header">
          <div className="community-app-brand">
            <button
              type="button"
              className="community-back-btn"
              onClick={onClose}
              aria-label="رجوع لشات إيجي"
            >
              <ArrowRight size={17} />
              <span>رجوع لشات إيجي</span>
            </button>
            <div className="community-app-title-wrap">
              <Users size={20} color="#34d399" />
              <h3>شات المجتمع أونلاين</h3>
              <span className="community-live-pill">● أونلاين</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </header>

        {/* Mobile Compact Tabs */}
        <div className="community-mobile-nav">
          <div className="community-rooms-bar">
            <button
              type="button"
              className={`community-room-tab ${section === 'public' ? 'active' : ''}`}
              onClick={() => setSection('public')}
            >
              <Globe size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
              العام
            </button>
            <button
              type="button"
              className={`community-room-tab ${section === 'friends' ? 'active' : ''}`}
              onClick={() => setSection('friends')}
            >
              <UserCheck size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
              الأصدقاء
              {incomingRequests.length > 0 && (
                <span className="community-req-badge">{incomingRequests.length}</span>
              )}
            </button>
            <button
              type="button"
              className={`community-room-tab ${section === 'match' ? 'active' : ''}`}
              onClick={() => setSection('match')}
            >
              <Shuffle size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
              ماتشميكنج
            </button>
            <button
              type="button"
              className={`community-room-tab ${section === 'gaming' ? 'active' : ''}`}
              onClick={() => setSection('gaming')}
            >
              <Gamepad2 size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
              الجيمنج
            </button>
          </div>
          {section === 'gaming' && (
            <div className="community-games-strip">
              {GAMING_ROOMS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`community-game-pill ${gamingRoom === g.id ? 'active' : ''}`}
                  onClick={() => setGamingRoom(g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          {section === 'friends' && friendChats.length > 0 && (
            <div className="community-games-strip">
              {friendChats.map((fc) => {
                const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                const otherName = fc.participantNames?.[otherId] || 'صديق';
                return (
                  <button
                    key={fc.id}
                    type="button"
                    className={`community-game-pill ${activeFriendChatId === fc.id ? 'active' : ''}`}
                    onClick={() => setActiveFriendChatId(fc.id)}
                  >
                    👤 {otherName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Full-Screen App Body: Desktop Sidebar + Main Chat Stage */}
        <div className="community-app-body">
          <aside className="community-sidebar">
            <div className="community-sidebar-section">
              <div className="community-sidebar-label">الغرف الرئيسية</div>
              <button
                type="button"
                className={`community-channel-btn ${section === 'public' ? 'active' : ''}`}
                onClick={() => setSection('public')}
              >
                <Globe size={16} />
                <span>الشات العام</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'friends' ? 'active' : ''}`}
                onClick={() => setSection('friends')}
              >
                <UserCheck size={16} />
                <span>الأصدقاء والمكالمات 📞</span>
                {incomingRequests.length > 0 && (
                  <span className="community-req-badge">{incomingRequests.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'match' ? 'active' : ''}`}
                onClick={() => setSection('match')}
              >
                <Shuffle size={16} />
                <span>ماتشميكنج (2 بس)</span>
              </button>
            </div>

            {friendChats.length > 0 && (
              <div className="community-sidebar-section">
                <div className="community-sidebar-label">أصدقائك ({friendChats.length})</div>
                {friendChats.map((fc) => {
                  const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                  const otherName = fc.participantNames?.[otherId] || 'صديق';
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      className={`community-channel-btn ${section === 'friends' && activeFriendChatId === fc.id ? 'active' : ''}`}
                      onClick={() => {
                        setSection('friends');
                        setActiveFriendChatId(fc.id);
                      }}
                    >
                      <Phone size={14} color="#34d399" />
                      <span>{otherName}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="community-sidebar-section">
              <div className="community-sidebar-label">
                <Gamepad2 size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
                غرف الجيمنج (7 ألعاب)
              </div>
              {GAMING_ROOMS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`community-channel-btn ${section === 'gaming' && gamingRoom === g.id ? 'active' : ''}`}
                  onClick={() => {
                    setSection('gaming');
                    setGamingRoom(g.id);
                  }}
                >
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
          </aside>

          <main className="community-main-stage">
            <div className="community-stage-banner">
              <span>{activeRoomTitle}</span>
              <span className="community-stage-hint">اضغط "+ إضافة صديق" جنب أي اسم عشان تضيفه وتتصل بيه 📞</span>
            </div>

            {!user ? (
              <div className="community-guest-gate">
                <Users size={44} color="#34d399" />
                <h4>ادخل اتكلم أونلاين مع الناس والـ AI! 🌍💬</h4>
                <p>
                  سجّل بحساب Google في ثانية واحدة عشان تدخل الشات العام، تضيف أصدقاء وتتصل بيهم صوتياً، وتدخل غرف الجيمنج والماتشميكنج!
                </p>
                <button type="button" className="btn-primary" onClick={() => onSignIn?.()}>
                  <LogIn size={16} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                  سجّل بحساب Google وادخل الشات
                </button>
              </div>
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
                  <div className="community-guest-gate">
                    <UserPlus size={46} color="#34d399" />
                    <h4>قائمة أصدقائك فاضية لسه 👥</h4>
                    <p>
                      ادخل <strong>الشات العام</strong> أو <strong>غرف الجيمنج</strong> أو <strong>الماتشميكنج</strong> واضغط زرار <strong>"+ إضافة صديق"</strong> جنب أي شخص — أول ما يقبل هتتكلموا هنا لوحدكم في أي وقت وتقدروا تعملوا مكالمات صوتية 📞!
                    </p>
                    <button type="button" className="btn-primary" onClick={() => setSection('public')}>
                      <Globe size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                      روح الشات العام وتعرّف على ناس
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Active Friend Header + Real-Time WebRTC Voice Call Bar */}
                    <div className={`community-call-bar ${callState !== 'idle' ? 'active-call' : ''}`}>
                      <div className="community-call-info">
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
                              متصل صوتياً مع <strong>{activeFriendName}</strong> • {formatDuration(callSeconds)}
                            </span>
                          </>
                        ) : (
                          <span>
                            💬 شات خاص مع صديقك <strong>{activeFriendName}</strong>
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
                    ? 'أول ما شخص تاني يضغط بحث، هتدخلوا سوا في غرفة خاصة بيكم إنتوا الاتنين بس — وتقدروا تضيفوا بعض أصدقاء أو تستدعوا شات إيجي!'
                    : 'اضغط بحث وهندخّلك في شات خاص 1 ضد 1 مع شخص عشوائي أونلاين — وتقدروا تضيفوا بعض في قائمة الأصدقاء!'}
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
                )}
                {renderMessagesArea()}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
