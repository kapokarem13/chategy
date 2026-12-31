import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  Film,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Paperclip,
  Phone,
  PhoneOff,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X
} from 'lucide-react';
import { db } from './firebase';
import WatchReelsTogether from './WatchReelsTogether.jsx';
import ProfileModal from './ProfileModal.jsx';
import { InteractiveMcqCard, parseMessageSegments } from './InteractiveMcq.jsx';
import { formatUnreadBadge, loadLastSeenMap, saveLastSeenTimestamp } from './unreadTracker.js';
import { useProfileAvatars } from './useProfileAvatars.js';

const RTC_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    {
      urls: [
        'turn:openrelay.metered.ca:80',
        'turn:openrelay.metered.ca:443',
        'turn:openrelay.metered.ca:443?transport=tcp'
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ],
  iceCandidatePoolSize: 6
};

function generateGroupCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function GroupVideoTile({ stream, label, muted = false }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  const handleFs = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitEnterFullscreen) el.webkitEnterFullscreen();
  };

  return (
    <div className="group-video-tile">
      <div className="screen-share-tile-head">
        <span>{label}</span>
        <button type="button" className="screen-share-fs-btn" onClick={handleFs} title="تكبير">
          <Maximize2 size={12} />
        </button>
      </div>
      <video ref={videoRef} className="group-video-el" autoPlay playsInline muted={muted} />
    </div>
  );
}

export default function GroupChatPanel({
  user,
  isOwner,
  buildApiHeaders,
  friendsList = [],
  studyOnly = false
}) {
  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedCreateFriends, setSelectedCreateFriends] = useState([]);
  const [addFriendDrawerOpen, setAddFriendDrawerOpen] = useState(false);
  const [watchPartyOpen, setWatchPartyOpen] = useState(false);
  const [addingFriendUid, setAddingFriendUid] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Group chat messages + AI + Shared Lecture Study Uploads
  const [messages, setMessages] = useState([]);
  const avatarsByUid = useProfileAvatars(
    messages.filter((m) => !m.isAi && m.senderId).map((m) => m.senderId),
    Boolean(user)
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [studyAttachments, setStudyAttachments] = useState([]);
  const [viewingProfile, setViewingProfile] = useState(null);
  const studyFileInputRef = useRef(null);
  const bottomRef = useRef(null);

  // Group Voice / Video / Screen Call state
  const [inCallGroupId, setInCallGroupId] = useState(null);
  const [callMembers, setCallMembers] = useState([]);
  const [micMuted, setMicMuted] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [localVideoStream, setLocalVideoStream] = useState(null);
  const [remoteVideos, setRemoteVideos] = useState([]); // [{ peerUid, stream }]
  const [audioBlocked, setAudioBlocked] = useState(false);

  const audioStreamRef = useRef(null);
  const camStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // peerUid -> { pc, audioEl, videoSender, pendingIce, remoteDescSet }
  const inCallGroupRef = useRef(null);
  const heartbeatRef = useRef(null);
  const activeCallUidsRef = useRef(new Set());

  const activeGroup = groups.find((g) => g.id === activeGroupId) || null;

  const [groupLastSeen, setGroupLastSeen] = useState(() => loadLastSeenMap());
  const [groupRecentMsgs, setGroupRecentMsgs] = useState({}); // groupId -> [{ senderId, createdAt }]
  const groupSessionStartRef = useRef(Date.now());

  useEffect(() => {
    if (!user || groups.length === 0) {
      setGroupRecentMsgs({});
      return undefined;
    }
    const unsubs = groups.slice(0, 20).map((g) => {
      const q = query(
        collection(db, 'groups', g.id, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      return onSnapshot(
        q,
        (snap) => {
          setGroupRecentMsgs((prev) => ({
            ...prev,
            [g.id]: snap.docs.map((d) => {
              const data = d.data();
              return { senderId: data.senderId || '', createdAt: Number(data.createdAt || 0) };
            })
          }));
        },
        () => {}
      );
    });
    return () => unsubs.forEach((u) => u());
  }, [user, groups]);

  useEffect(() => {
    if (!user || !activeGroupId) return;
    const key = `group:${activeGroupId}`;
    const now = Date.now();
    saveLastSeenTimestamp(key, now);
    setGroupLastSeen((prev) => ({ ...prev, [key]: now }));
  }, [user, activeGroupId, messages.length]);

  const unreadByGroup = React.useMemo(() => {
    const out = {};
    if (!user) return out;
    Object.entries(groupRecentMsgs).forEach(([gid, list]) => {
      if (activeGroupId === gid) {
        out[gid] = 0;
        return;
      }
      const since = Number(groupLastSeen[`group:${gid}`] || groupSessionStartRef.current);
      out[gid] = (list || []).filter(
        (m) => m.senderId && m.senderId !== user.uid && m.createdAt > since
      ).length;
    });
    return out;
  }, [user, activeGroupId, groupRecentMsgs, groupLastSeen]);

  // 1. Subscribe to groups where I am a member
  useEffect(() => {
    if (!user) return undefined;
    const q = query(collection(db, 'groups'), where('memberUids', 'array-contains', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setGroups(list);
      },
      (err) => console.warn('Groups list error:', err)
    );
    return () => unsub();
  }, [user]);

  // 2. Subscribe to messages of active group
  useEffect(() => {
    if (!user || !activeGroupId) {
      setMessages([]);
      return undefined;
    }
    const q = query(
      collection(db, 'groups', activeGroupId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
        setMessages(list);
      },
      (err) => console.warn('Group messages error:', err)
    );
    return () => unsub();
  }, [user, activeGroupId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeGroupId]);

  // ================= GROUP CALL WEBRTC HELPERS =================
  const removeRemoteVideo = (peerUid) => {
    setRemoteVideos((prev) => prev.filter((item) => item.peerUid !== peerUid));
  };

  const upsertRemoteVideo = (peerUid, stream) => {
    setRemoteVideos((prev) => {
      const rest = prev.filter((item) => item.peerUid !== peerUid);
      return [...rest, { peerUid, stream }];
    });
  };

  const closePeer = (peerUid) => {
    const entry = peersRef.current.get(peerUid);
    if (!entry) return;
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.close();
    } catch {
      // ignore
    }
    if (entry.audioEl) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch {
        // ignore
      }
    }
    peersRef.current.delete(peerUid);
    removeRemoteVideo(peerUid);
  };

  const getActiveLocalVideoTrack = () =>
    screenStreamRef.current?.getVideoTracks?.()[0] ||
    camStreamRef.current?.getVideoTracks?.()[0] ||
    null;

  const syncVideoTrackToAllPeers = (track) => {
    for (const entry of peersRef.current.values()) {
      if (entry.videoSender) {
        entry.videoSender.replaceTrack(track || null).catch(() => {});
      }
    }
  };

  const cleanupCall = () => {
    for (const uid of Array.from(peersRef.current.keys())) {
      closePeer(uid);
    }
    setRemoteVideos([]);
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    setLocalVideoStream(null);
    setCamOn(false);
    setSharingScreen(false);
    setMicMuted(false);
    setAudioBlocked(false);
  };

  const sendSignal = async (groupId, toUid, type, payloadObj) => {
    if (!user || !groupId || !toUid || toUid === user.uid) return;
    try {
      await addDoc(collection(db, 'groups', groupId, 'callSignals'), {
        fromUid: user.uid,
        toUid,
        type,
        payload: JSON.stringify(payloadObj).slice(0, 15000),
        createdAt: Date.now()
      });
    } catch {
      // ignore
    }
  };

  const ensurePeer = (groupId, peerUid) => {
    const existing = peersRef.current.get(peerUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, audioStreamRef.current);
      });
    }

    const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
    const currentVideoTrack = getActiveLocalVideoTrack();
    if (currentVideoTrack) {
      videoTransceiver.sender.replaceTrack(currentVideoTrack).catch(() => {});
    }

    const entry = {
      pc,
      audioEl,
      videoSender: videoTransceiver.sender,
      pendingIce: [],
      remoteDescSet: false
    };
    peersRef.current.set(peerUid, entry);

    pc.ontrack = (event) => {
      const track = event.track;
      if (!track) return;
      if (track.kind === 'audio') {
        const stream = event.streams?.[0] || new MediaStream([track]);
        audioEl.srcObject = stream;
        audioEl.muted = false;
        audioEl.volume = 1.0;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => setAudioBlocked(true));
        }
      } else if (track.kind === 'video') {
        const videoStream = new MediaStream([track]);
        track.onunmute = () => upsertRemoteVideo(peerUid, videoStream);
        track.onmute = () => removeRemoteVideo(peerUid);
        track.onended = () => removeRemoteVideo(peerUid);
        if (!track.muted && track.readyState === 'live') {
          upsertRemoteVideo(peerUid, videoStream);
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendSignal(groupId, peerUid, 'ice', {
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex
      });
    };

    return entry;
  };

  const leaveGroupCall = async (targetGid = inCallGroupRef.current) => {
    const gid = targetGid;
    inCallGroupRef.current = null;
    setInCallGroupId(null);
    cleanupCall();
    if (gid && user) {
      try {
        await deleteDoc(doc(db, 'groups', gid, 'callMembers', user.uid));
      } catch {
        // ignore
      }
    }
  };

  const joinGroupCall = async (withVideo = false) => {
    if (!user || !activeGroupId) return;
    setErrorMsg('');
    try {
      if (inCallGroupRef.current && inCallGroupRef.current !== activeGroupId) {
        await leaveGroupCall(inCallGroupRef.current);
      }

      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      audioStreamRef.current = audioStream;

      let cameraStarted = false;
      if (withVideo) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
          });
          camStreamRef.current = camStream;
          setLocalVideoStream(camStream);
          setCamOn(true);
          cameraStarted = true;
        } catch {
          setErrorMsg('الكاميرا مش متاحة، دخلناك بالمكالمة الصوتية 🎙️');
        }
      }

      const now = Date.now();
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';

      await setDoc(doc(db, 'groups', activeGroupId, 'callMembers', user.uid), {
        uid: user.uid,
        displayName: safeName,
        photoURL: safePhoto,
        muted: false,
        videoOn: cameraStarted,
        joinedAt: now,
        lastSeen: now
      });

      inCallGroupRef.current = activeGroupId;
      setInCallGroupId(activeGroupId);

      heartbeatRef.current = setInterval(() => {
        if (!inCallGroupRef.current || !user) return;
        updateDoc(doc(db, 'groups', inCallGroupRef.current, 'callMembers', user.uid), {
          lastSeen: Date.now()
        }).catch(() => {});
      }, 25000);
    } catch (err) {
      console.warn('Join group call error:', err);
      cleanupCall();
      setErrorMsg('اسمح بالميكروفون عشان تدخل المكالمة الجماعية 🎙️');
    }
  };

  const toggleGroupMic = async () => {
    if (!audioStreamRef.current || !inCallGroupId || !user) return;
    const next = !micMuted;
    audioStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    updateDoc(doc(db, 'groups', inCallGroupId, 'callMembers', user.uid), {
      muted: next,
      lastSeen: Date.now()
    }).catch(() => {});
  };

  const toggleGroupCamera = async () => {
    if (!inCallGroupId || !user) return;
    setErrorMsg('');
    if (camOn) {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
      }
      setCamOn(false);
      if (!sharingScreen) {
        setLocalVideoStream(null);
        syncVideoTrackToAllPeers(null);
      }
      updateDoc(doc(db, 'groups', inCallGroupId, 'callMembers', user.uid), {
        videoOn: sharingScreen,
        lastSeen: Date.now()
      }).catch(() => {});
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        setSharingScreen(false);
      }
      camStreamRef.current = camStream;
      setLocalVideoStream(camStream);
      setCamOn(true);
      const track = camStream.getVideoTracks()[0];
      syncVideoTrackToAllPeers(track);
      updateDoc(doc(db, 'groups', inCallGroupId, 'callMembers', user.uid), {
        videoOn: true,
        lastSeen: Date.now()
      }).catch(() => {});
    } catch {
      setErrorMsg('اسمح بالكاميرا عشان تفتح الفيديو 📹');
    }
  };

  const toggleGroupScreenShare = async () => {
    if (!inCallGroupId || !user) return;
    setErrorMsg('');
    if (sharingScreen) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setSharingScreen(false);
      const fallbackCam = camStreamRef.current?.getVideoTracks?.()[0] || null;
      setLocalVideoStream(fallbackCam ? camStreamRef.current : null);
      syncVideoTrackToAllPeers(fallbackCam);
      updateDoc(doc(db, 'groups', inCallGroupId, 'callMembers', user.uid), {
        videoOn: Boolean(fallbackCam),
        lastSeen: Date.now()
      }).catch(() => {});
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('مشاركة الشاشة مدعومة على الكمبيوتر وتطبيق ويندوز ومتصفح Chrome/Edge 🖥️');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 }, width: { ideal: 1280 } },
        audio: false
      });
      const track = stream.getVideoTracks()[0];
      if (!track) return;
      screenStreamRef.current = stream;
      setSharingScreen(true);
      setLocalVideoStream(stream);
      syncVideoTrackToAllPeers(track);
      track.onended = () => {
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach((t) => t.stop());
          screenStreamRef.current = null;
        }
        setSharingScreen(false);
        const fallbackCam = camStreamRef.current?.getVideoTracks?.()[0] || null;
        setLocalVideoStream(fallbackCam ? camStreamRef.current : null);
        syncVideoTrackToAllPeers(fallbackCam);
      };
      updateDoc(doc(db, 'groups', inCallGroupId, 'callMembers', user.uid), {
        videoOn: true,
        lastSeen: Date.now()
      }).catch(() => {});
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setErrorMsg('تعذر فتح مشاركة الشاشة.');
      }
    }
  };

  // Subscribe to callMembers of activeGroupId
  useEffect(() => {
    if (!user || !activeGroupId) {
      setCallMembers([]);
      return undefined;
    }
    const unsub = onSnapshot(
      collection(db, 'groups', activeGroupId, 'callMembers'),
      (snap) => {
        const cutoff = Date.now() - 120000;
        const active = snap.docs
          .map((d) => d.data())
          .filter((m) => m && typeof m.lastSeen === 'number' && m.lastSeen >= cutoff)
          .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        setCallMembers(active);

        if (inCallGroupRef.current === activeGroupId && audioStreamRef.current) {
          const activeUids = new Set(active.map((m) => m.uid));
          activeCallUidsRef.current = activeUids;
          for (const existingPeerUid of Array.from(peersRef.current.keys())) {
            if (!activeUids.has(existingPeerUid)) {
              closePeer(existingPeerUid);
            }
          }
          active.forEach(async (m) => {
            if (m.uid === user.uid) return;
            if (user.uid < m.uid && !peersRef.current.has(m.uid)) {
              const entry = ensurePeer(activeGroupId, m.uid);
              try {
                const offer = await entry.pc.createOffer({
                  offerToReceiveAudio: true,
                  offerToReceiveVideo: true
                });
                await entry.pc.setLocalDescription(offer);
                await sendSignal(activeGroupId, m.uid, 'offer', {
                  type: offer.type,
                  sdp: offer.sdp
                });
              } catch {
                // ignore
              }
            }
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user, activeGroupId, inCallGroupId]);

  // Subscribe to incoming callSignals in joined group
  useEffect(() => {
    if (!user || !inCallGroupId) return undefined;
    const q = query(
      collection(db, 'groups', inCallGroupId, 'callSignals'),
      where('toUid', '==', user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      snap.docChanges().forEach(async (change) => {
        if (change.type !== 'added') return;
        const sig = change.doc.data();
        deleteDoc(change.doc.ref).catch(() => {});
        if (!sig?.fromUid || !sig?.payload) return;
        if (
          activeCallUidsRef.current.size > 0 &&
          !activeCallUidsRef.current.has(sig.fromUid)
        ) {
          return;
        }
        let parsed;
        try {
          parsed = JSON.parse(sig.payload);
        } catch {
          return;
        }
        const entry = ensurePeer(inCallGroupId, sig.fromUid);
        try {
          if (sig.type === 'offer') {
            await entry.pc.setRemoteDescription(new RTCSessionDescription(parsed));
            entry.remoteDescSet = true;
            for (const c of entry.pendingIce) {
              await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            entry.pendingIce = [];
            const answer = await entry.pc.createAnswer();
            await entry.pc.setLocalDescription(answer);
            await sendSignal(inCallGroupId, sig.fromUid, 'answer', {
              type: answer.type,
              sdp: answer.sdp
            });
          } else if (sig.type === 'answer') {
            if (!entry.remoteDescSet) {
              await entry.pc.setRemoteDescription(new RTCSessionDescription(parsed));
              entry.remoteDescSet = true;
              for (const c of entry.pendingIce) {
                await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
              entry.pendingIce = [];
            }
          } else if (sig.type === 'ice' && parsed.candidate) {
            if (entry.remoteDescSet) {
              await entry.pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
            } else {
              entry.pendingIce.push(parsed);
            }
          }
        } catch {
          // ignore
        }
      });
    });
    return () => unsub();
  }, [user, inCallGroupId]);

  useEffect(() => {
    return () => {
      if (inCallGroupRef.current) {
        leaveGroupCall(inCallGroupRef.current);
      }
    };
  }, []);

  // ================= GROUP CRUD + CHAT + AI =================
  const toggleCreateFriend = (uid) => {
    setSelectedCreateFriends((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateGroup = async (e) => {
    e?.preventDefault();
    const rawName = newGroupName.trim();
    const cleanName = (studyOnly && !rawName.startsWith('📚') ? `📚 ${rawName}` : rawName).slice(0, 60);
    if (!cleanName || !user || busyAction) return;
    setBusyAction(true);
    setErrorMsg('');
    try {
      const code = generateGroupCode();
      const now = Date.now();
      const safeUserName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const gRef = doc(db, 'groups', code);
      let currentUids = [user.uid];
      let currentNames = { [user.uid]: safeUserName };
      await setDoc(gRef, {
        name: cleanName,
        code,
        creatorUid: user.uid,
        memberUids: currentUids,
        memberNames: currentNames,
        createdAt: now,
        updatedAt: now
      });

      // Immediately add any friends selected before creation (server-verified via areFriends)
      const pickedFriends = friendsList.filter(
        (f) => selectedCreateFriends.includes(f.uid) && f.uid !== user.uid
      );
      for (const f of pickedFriends) {
        if (currentUids.length >= 25) break;
        const safeFriendName = String(f.name || 'صديق').trim().slice(0, 60) || 'صديق';
        currentUids = [...currentUids, f.uid];
        currentNames = { ...currentNames, [f.uid]: safeFriendName };
        try {
          await updateDoc(gRef, {
            memberUids: currentUids,
            memberNames: currentNames,
            updatedAt: Date.now()
          });
        } catch {
          // rollback local list if a single friend failed
          currentUids = currentUids.slice(0, -1);
          delete currentNames[f.uid];
        }
      }

      setNewGroupName('');
      setSelectedCreateFriends([]);
      setActiveGroupId(code);
    } catch (err) {
      console.warn('Create group error:', err);
      setErrorMsg('تعذر إنشاء المجموعة، جرب تاني.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddFriendToGroup = async (friend) => {
    if (!activeGroup || !user || !friend?.uid || addingFriendUid) return;
    if ((activeGroup.memberUids || []).includes(friend.uid)) return;
    if ((activeGroup.memberUids?.length || 0) >= 25) {
      setErrorMsg('المجموعة وصلت للحد الأقصى (25 عضو).');
      return;
    }
    setAddingFriendUid(friend.uid);
    setErrorMsg('');
    try {
      const safeFriendName = String(friend.name || 'صديق').trim().slice(0, 60) || 'صديق';
      await updateDoc(doc(db, 'groups', activeGroup.id), {
        memberUids: [...(activeGroup.memberUids || []), friend.uid],
        memberNames: { ...(activeGroup.memberNames || {}), [friend.uid]: safeFriendName },
        updatedAt: Date.now()
      });
    } catch (err) {
      console.warn('Add friend to group error:', err);
      setErrorMsg('تعذر إضافة الصديق للمجموعة حالياً.');
    } finally {
      setAddingFriendUid('');
    }
  };

  const handleJoinGroup = async (e) => {
    e?.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code) || !user || busyAction) {
      setErrorMsg('اكتب كود المجموعة المكوّن من 6 حروف أو أرقام.');
      return;
    }
    setBusyAction(true);
    setErrorMsg('');
    try {
      const gRef = doc(db, 'groups', code);
      const snap = await getDoc(gRef);
      if (!snap.exists()) {
        setErrorMsg('مفيش مجموعة بالكود ده — اتأكد من الكود.');
        return;
      }
      const data = snap.data();
      if (Array.isArray(data.memberUids) && data.memberUids.includes(user.uid)) {
        setJoinCodeInput('');
        setActiveGroupId(code);
        return;
      }
      if ((data.memberUids?.length || 0) >= 25) {
        setErrorMsg('المجموعة وصلت للحد الأقصى (25 عضو).');
        return;
      }
      const safeUserName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      await updateDoc(gRef, {
        memberUids: [...(data.memberUids || []), user.uid],
        memberNames: { ...(data.memberNames || {}), [user.uid]: safeUserName },
        updatedAt: Date.now()
      });
      setJoinCodeInput('');
      setActiveGroupId(code);
    } catch (err) {
      console.warn('Join group error:', err);
      setErrorMsg('تعذر الانضمام للمجموعة حالياً.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!activeGroup || !user) return;
    if (inCallGroupId === activeGroup.id) {
      await leaveGroupCall(activeGroup.id);
    }
    try {
      const nextUids = (activeGroup.memberUids || []).filter((id) => id !== user.uid);
      if (nextUids.length === 0) {
        await deleteDoc(doc(db, 'groups', activeGroup.id));
      } else {
        const nextNames = { ...(activeGroup.memberNames || {}) };
        delete nextNames[user.uid];
        await updateDoc(doc(db, 'groups', activeGroup.id), {
          memberUids: nextUids,
          memberNames: nextNames,
          updatedAt: Date.now()
        });
      }
      setActiveGroupId('');
    } catch (err) {
      console.warn('Leave group error:', err);
    }
  };

  const lastStudyAttsRef = useRef([]);

  const handleStudyFilePick = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded = [];
    for (const file of files) {
      if (file.type === 'application/pdf' && file.size > 3.2 * 1024 * 1024) {
        setErrorMsg(
          `ملف "${file.name}" حجمه ${(file.size / 1024 / 1024).toFixed(1)} ميجا — الحد الأقصى في غرف المذاكرة 3.2 ميجا عشان يتبعت بسرعة! (ممكن تضغط الـ PDF أو تبعت صور السلايدات)`
        );
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        setErrorMsg(`الملف "${file.name}" كبير جداً — جرّب ملف أصغر من 3 ميجا.`);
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
      setStudyAttachments((prev) => [...prev, ...loaded].slice(0, 4));
      lastStudyAttsRef.current = [...loaded].slice(0, 4);
      setErrorMsg('');
    }
  };

  const summonAiInGroup = async (promptOverride = '', forceStudy = false) => {
    if (!user || !activeGroup || aiBusy) return;
    setAiBusy(true);
    setErrorMsg('');
    const currentAtts =
      studyAttachments.length > 0
        ? [...studyAttachments]
        : forceStudy || studyOnly
          ? [...lastStudyAttsRef.current]
          : [];
    const isFreshUpload = studyAttachments.length > 0;
    const isStudy =
      Boolean(forceStudy) ||
      studyOnly ||
      currentAtts.length > 0 ||
      /📚|مذاكر/i.test(activeGroup.name || '');

    try {
      if (isFreshUpload) {
        const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
        const safePhoto =
          typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
            ? user.photoURL.slice(0, 512)
            : '';
        const namesLabel = currentAtts.map((a) => a.name).join('، ').slice(0, 240);
        await addDoc(collection(db, 'groups', activeGroup.id, 'messages'), {
          senderId: user.uid,
          senderName: safeName,
          senderPhoto: safePhoto,
          isOwner: Boolean(isOwner),
          isAi: false,
          text: `📚 رفع محاضرة للمذاكرة سوا: ${namesLabel}${promptOverride ? `\n📝 ${promptOverride}` : ''}`.slice(0, 1000),
          createdAt: Date.now()
        }).catch(() => {});
      }

      const headers = buildApiHeaders
        ? await buildApiHeaders(true)
        : { 'Content-Type': 'application/json' };
      const recentContext = messages.slice(-8).map((m) => ({
        senderName: m.senderName,
        text: m.text
      }));
      const resp = await fetch('/api/community-ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: promptOverride || draft.trim(),
          roomLabel: `${isStudy ? 'غرفة مذاكرة' : 'مجموعة'}: ${activeGroup.name}`,
          recentMessages: recentContext,
          callerName: user.displayName || 'صاحبي',
          studyMode: isStudy,
          attachments: currentAtts
        })
      });
      if (resp.status === 413) {
        throw new Error('حجم المحاضرة أكبر من 3.2 ميجا — اضغط الـ PDF أو ابعت صور السلايدات!');
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || `تعذر استدعاء شات إيجي (كود ${resp.status})`);
      }
      if (isFreshUpload) {
        setStudyAttachments([]);
      }
      await addDoc(collection(db, 'groups', activeGroup.id, 'messages'), {
        senderId: user.uid,
        senderName: isStudy ? 'شات إيجي AI 🎓' : 'شات إيجي AI 🤖',
        senderPhoto: '',
        isOwner: false,
        isAi: true,
        text: String(data.reply).trim().slice(0, 7600),
        createdAt: Date.now()
      });
    } catch (err) {
      setErrorMsg(err.message || 'تعذر استدعاء شات إيجي دلوقتي.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSendGroupMessage = async (e) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || !user || !activeGroup || sending) return;
    setSending(true);
    setErrorMsg('');
    try {
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      await addDoc(collection(db, 'groups', activeGroup.id, 'messages'), {
        senderId: user.uid,
        senderName: safeName,
        senderPhoto: safePhoto,
        isOwner: Boolean(isOwner),
        isAi: false,
        text: clean.slice(0, 500),
        createdAt: Date.now()
      });
      setDraft('');
      const isStudyRoom = studyOnly || /📚|مذاكر/i.test(activeGroup.name || '');
      if (
        /(@شات\s*ايجي|@شات\s*إيجي|@ai|يا\s*شات\s*ايجي|يا\s*شات\s*إيجي)/i.test(clean) ||
        (isStudyRoom && /(?:اشرح|شرح|لخص|فهمني|فهّمني|امتحان|mcq|اسئلة|أسئلة|كويز|سلايد)/i.test(clean))
      ) {
        summonAiInGroup(clean, isStudyRoom);
      }
    } catch {
      setErrorMsg('تعذر إرسال الرسالة في المجموعة.');
    } finally {
      setSending(false);
    }
  };

  const copyInviteCode = () => {
    if (!activeGroup?.code) return;
    navigator.clipboard?.writeText(activeGroup.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const unlockAudio = () => {
    let anyBlocked = false;
    for (const entry of peersRef.current.values()) {
      if (entry.audioEl && entry.audioEl.srcObject) {
        entry.audioEl.muted = false;
        entry.audioEl.volume = 1.0;
        entry.audioEl.play().catch(() => {
          anyBlocked = true;
        });
      }
    }
    setAudioBlocked(anyBlocked);
  };

  const isInThisGroupCall = inCallGroupId === activeGroup?.id;
  const getCallMemberName = (uid) =>
    callMembers.find((m) => m.uid === uid)?.displayName ||
    activeGroup?.memberNames?.[uid] ||
    'عضو';

  // ================= VIEW 1: GROUPS HUB (CREATE / JOIN / PICK) =================
  if (!activeGroup) {
    return (
      <div className="groups-hub">
        <div className="groups-hub-cards">
          <form className="group-action-card" onSubmit={handleCreateGroup}>
            <h4>
              {studyOnly ? <BookOpen size={16} color="#34d399" /> : <Plus size={16} />}
              {studyOnly ? ' 📚 إنشاء غرفة مذاكرة جديدة (مع AI)' : ' إنشاء مجموعة جديدة'}
            </h4>
            <p>
              {studyOnly
                ? 'أول ذكاء اصطناعي تذاكر بيه أنت وصاحبك أو شلتك في نفس الشات! ارفع المحاضرة PDF أو سلايدات وشات إيجي يشرحهالكم سلايد سلايد + فيديو كول 🎓📹🔥'
                : 'اعمل شلة أو جروب خاص بيكم فيه شات + مكالمات صوت وفيديو جماعية + مذاكرة بالـ AI 🤖'}
            </p>
            <div className="group-inline-form">
              <input
                type="text"
                className="community-input"
                placeholder={
                  studyOnly
                    ? 'اسم المادة أو المحاضرة (مثلاً: مذاكرة باثولوجي - محاضرة 3)...'
                    : 'اسم المجموعة (مثلاً: شلة الجيمنج)...'
                }
                value={newGroupName}
                maxLength={60}
                onChange={(e) => setNewGroupName(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={busyAction || !newGroupName.trim()}>
                {busyAction ? '...' : studyOnly ? 'ابدأ الغرفة' : 'إنشاء'}
              </button>
            </div>
            {friendsList.length > 0 && (
              <div className="group-friends-picker">
                <span className="group-friends-picker-label">
                  👥 اختار أصحابك اللي عايز تدخلهم قبل الإنشاء ({selectedCreateFriends.length} مختارين):
                </span>
                <div className="group-friends-chips">
                  {friendsList.map((f) => {
                    const isSelected = selectedCreateFriends.includes(f.uid);
                    return (
                      <button
                        key={f.uid}
                        type="button"
                        className={`group-friend-chip ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleCreateFriend(f.uid)}
                      >
                        {isSelected ? <Check size={12} /> : <Plus size={12} />}
                        <span>{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </form>

          <form className="group-action-card" onSubmit={handleJoinGroup}>
            <h4>
              <Users size={16} /> انضمام لمجموعة بكود الدعوة
            </h4>
            <p>لو صاحبك عمل مجموعة، خد منه الكود (6 حروف) وادخل فوراً!</p>
            <div className="group-inline-form">
              <input
                type="text"
                className="community-input"
                placeholder="اكتب الكود (مثال: A7K9P2)"
                value={joinCodeInput}
                maxLength={6}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              />
              <button type="submit" className="btn-primary" disabled={busyAction || joinCodeInput.trim().length < 6}>
                دخول
              </button>
            </div>
          </form>
        </div>

        {errorMsg && <div className="community-error">{errorMsg}</div>}

        <div className="groups-list-box">
          <div className="mobile-lobby-label">👨‍👩‍👧‍👦 مجموعاتك ({groups.length})</div>
          {groups.length === 0 ? (
            <div className="community-empty">لسه مش في أي مجموعة — اعمل أول مجموعة فوق وابعت كودها لأصحابك! 🚀</div>
          ) : (
            <div className="groups-grid">
              {groups.map((g) => {
                const gUnread = Number(unreadByGroup[g.id] || 0);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="group-item-card"
                    onClick={() => {
                      setAddFriendDrawerOpen(false);
                      setActiveGroupId(g.id);
                    }}
                  >
                    <strong style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span>{g.name}</span>
                      {gUnread > 0 && (
                        <span className="chat-unread-badge">{formatUnreadBadge(gUnread)}</span>
                      )}
                    </strong>
                    <span>
                      👥 {g.memberUids?.length || 1} أعضاء • كود: <code>{g.code}</code>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  const inviteableFriends = friendsList.filter(
    (f) => f.uid !== user?.uid && !(activeGroup.memberUids || []).includes(f.uid)
  );

  // ================= VIEW 2: ACTIVE GROUP CHAT + GROUP VOICE/VIDEO CALL + AI =================
  return (
    <div className="group-active-stage">
      {/* Slim Group Bar: Name + Invite Code + Add Friends + Voice/Video Call + AI + Back */}
      <div className="group-top-bar">
        <div className="group-top-info">
          <button
            type="button"
            className="community-match-action"
            onClick={() => {
              setAddFriendDrawerOpen(false);
              setActiveGroupId('');
            }}
          >
            ← مجموعاتي
          </button>
          <strong>{activeGroup.name}</strong>
          <button
            type="button"
            className="group-code-pill"
            onClick={copyInviteCode}
            title="انسخ كود الدعوة وابعته لأصحابك"
          >
            {copiedCode ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedCode ? 'تم النسخ!' : `كود: ${activeGroup.code}`}</span>
          </button>
          <span className="group-members-count">👥 {activeGroup.memberUids?.length || 1}</span>
        </div>

        <div className="group-top-actions">
          <button
            type="button"
            className={`community-match-action ${watchPartyOpen ? 'accept' : ''}`}
            onClick={() => setWatchPartyOpen((v) => !v)}
            title="اتفرجوا على الريلز سوا في المجموعة لايف!"
          >
            <Film size={13} />
            <span>ريلز سوا 🎬</span>
          </button>
          <button
            type="button"
            className={`community-match-action ${addFriendDrawerOpen ? 'accept' : ''}`}
            onClick={() => setAddFriendDrawerOpen((v) => !v)}
            title="أضف صديق من قائمة أصدقائك للمجموعة"
          >
            <UserPlus size={13} />
            <span>إضافة صديق</span>
          </button>
          {!isInThisGroupCall ? (
            <>
              <button
                type="button"
                className="community-call-btn start"
                onClick={() => joinGroupCall(false)}
                title="ابدأ أو انضم لمكالمة صوتية جماعية"
              >
                <Phone size={14} />
                <span>{callMembers.length > 0 ? `انضم صوت (${callMembers.length})` : 'مكالمة صوت'}</span>
              </button>
              <button
                type="button"
                className="community-call-btn video"
                onClick={() => joinGroupCall(true)}
                title="ابدأ أو انضم لمكالمة فيديو جماعية"
              >
                <Video size={14} />
                <span>فيديو جماعي</span>
              </button>
            </>
          ) : (
            <>
              {audioBlocked && (
                <button type="button" className="community-call-btn start" onClick={unlockAudio}>
                  <Volume2 size={14} />
                  <span>السماعة</span>
                </button>
              )}
              <button
                type="button"
                className={`community-call-btn ${micMuted ? 'muted' : ''}`}
                onClick={toggleGroupMic}
              >
                {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
              </button>
              <button
                type="button"
                className={`community-call-btn ${camOn ? 'screen-active' : 'video'}`}
                onClick={toggleGroupCamera}
                title={camOn ? 'اقفل الكاميرا' : 'افتح الكاميرا'}
              >
                {camOn ? <Video size={14} /> : <VideoOff size={14} />}
              </button>
              <button
                type="button"
                className={`community-call-btn ${sharingScreen ? 'screen-active' : 'screen'}`}
                onClick={toggleGroupScreenShare}
                title="مشاركة الشاشة"
              >
                {sharingScreen ? <MonitorOff size={14} /> : <Monitor size={14} />}
              </button>
              <button
                type="button"
                className="community-call-btn hangup"
                onClick={() => leaveGroupCall(activeGroup.id)}
              >
                <PhoneOff size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            className="community-top-tool-btn ai"
            disabled={aiBusy}
            onClick={() => summonAiInGroup(draft.trim())}
            title="استدعي شات إيجي AI جوه المجموعة"
          >
            <Bot size={14} />
            <span>{aiBusy ? '...' : 'AI'}</span>
          </button>
          <button
            type="button"
            className="community-del-btn"
            onClick={handleLeaveGroup}
            title="مغادرة المجموعة"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>

      {/* Inline Add Friends From My Friends List Drawer */}
      {addFriendDrawerOpen && (
        <div className="group-add-friends-drawer">
          <div className="group-add-friends-head">
            <span>👥 أضف أصحابك للمجموعة بضغطة واحدة:</span>
            <button
              type="button"
              className="community-match-action"
              onClick={() => setAddFriendDrawerOpen(false)}
            >
              إغلاق
            </button>
          </div>
          {inviteableFriends.length === 0 ? (
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {friendsList.length === 0
                ? 'لسه معندكش أصدقاء في قائمة الأصدقاء — تقدر تشاركهم كود المجموعة فوق!'
                : 'كل أصدقائك موجودين بالفعل في المجموعة دي ✅'}
            </div>
          ) : (
            <div className="group-friends-chips">
              {inviteableFriends.map((f) => (
                <button
                  key={f.uid}
                  type="button"
                  className="group-friend-chip selected"
                  disabled={addingFriendUid === f.uid}
                  onClick={() => handleAddFriendToGroup(f)}
                >
                  <Plus size={12} />
                  <span>{addingFriendUid === f.uid ? 'جاري الإضافة...' : f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Synchronized Watch Reels Together inside Group */}
      <WatchReelsTogether
        user={user}
        isOwner={isOwner}
        collectionName="groups"
        docId={activeGroup.id}
        forceOpen={watchPartyOpen}
        onCloseLocal={() => setWatchPartyOpen(false)}
      />

      {/* Live Group Video & Voice Call Strip */}
      {(isInThisGroupCall || callMembers.length > 0) && (
        <div className="group-call-stage">
          <div className="group-call-participants-strip">
            <span className="group-call-live-tag">● مكالمة شغالة ({callMembers.length})</span>
            {callMembers.map((m) => (
              <span key={m.uid} className="group-call-chip">
                {m.muted ? '🔇' : '🎙️'} {m.displayName} {m.videoOn ? '📹' : ''}
              </span>
            ))}
          </div>
          {(remoteVideos.length > 0 || localVideoStream) && (
            <div className="group-video-grid">
              {localVideoStream && (
                <GroupVideoTile
                  stream={localVideoStream}
                  label={sharingScreen ? '🖥️ شاشتك (لايف)' : '📹 كاميرتك (أنت)'}
                  muted
                />
              )}
              {remoteVideos.map((rv) => (
                <GroupVideoTile
                  key={rv.peerUid}
                  stream={rv.stream}
                  label={`📹 ${getCallMemberName(rv.peerUid)}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Spacious Group Messages List */}
      <div className="community-messages-list">
        {messages.length === 0 && (
          <div className="community-empty">
            {studyOnly || /📚|مذاكر/i.test(activeGroup.name || '')
              ? <>غرفة المذاكرة جاهزة! انسخ كود <strong>{activeGroup.code}</strong> وابعته لأصحابك، وارفع المحاضرة بزر <strong>📎</strong> عشان شات إيجي يشرحهالكم سلايد سلايد سوا! 🎓🔥</>
              : <>المجموعة جاهزة! انسخ كود <strong>{activeGroup.code}</strong> وابعته لأصحابك، أو اكتب <strong>@شات إيجي</strong> عشان يدخل معاكم! 🚀</>}
          </div>
        )}
        {messages.map((m) => {
          const isMine = !m.isAi && m.senderId === user.uid;
          const canDelete = isOwner || m.senderId === user.uid;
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
                  <span className="community-time">{formatTime(m.createdAt)}</span>
                  {canDelete && (
                    <button
                      type="button"
                      className="community-del-btn"
                      title="حذف الرسالة"
                      onClick={() => deleteDoc(doc(db, 'groups', activeGroup.id, 'messages', m.id)).catch(() => {})}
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

      {errorMsg && <div className="community-error">{errorMsg}</div>}

      {studyAttachments.length > 0 && (
        <div className="study-attach-bar">
          <div className="study-attach-pills">
            {studyAttachments.map((att) => (
              <span key={att.id} className="study-attach-pill">
                📄 {att.name}
                <button
                  type="button"
                  onClick={() => setStudyAttachments((prev) => prev.filter((x) => x.id !== att.id))}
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
              summonAiInGroup(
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

      <form className="community-composer" onSubmit={handleSendGroupMessage}>
        <input
          ref={studyFileInputRef}
          type="file"
          accept=".pdf,image/*,.txt,.md"
          multiple
          hidden
          onChange={handleStudyFilePick}
        />
        <button
          type="button"
          className="community-attach-btn"
          onClick={() => studyFileInputRef.current?.click()}
          title="ارفع محاضرة PDF أو صور سلايدات للمذاكرة مع شات إيجي"
        >
          <Paperclip size={16} />
        </button>
        <input
          type="text"
          className="community-input"
          placeholder={
            studyOnly
              ? 'اسأل @شات إيجي أو اتناقش مع أصحابك في المحاضرة...'
              : 'اكتب رسالة للمجموعة أو @شات إيجي...'
          }
          value={draft}
          maxLength={1000}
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

      {viewingProfile && (
        <ProfileModal
          user={user}
          isOwner={isOwner}
          targetUid={viewingProfile.uid}
          fallbackName={viewingProfile.name}
          fallbackPhoto={viewingProfile.photo}
          onClose={() => setViewingProfile(null)}
        />
      )}
    </div>
  );
}
