import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Radio,
  Volume2
} from 'lucide-react';
import { db } from './firebase';

export const VOICE_ROOMS = [
  { id: 'lounge', label: '🎙️ الدردشة الصوتية العامة', desc: 'اتكلم لايف مع أي حد أونلاين دلوقتي' },
  { id: 'gaming', label: '🎮 غرفة صوت الجيمنج', desc: 'تجمّع الجيمرز ومحادثات اللعب لايف' },
  { id: 'music', label: '🎵 سهرة وأغاني لايف', desc: 'سهر وضحك وموسيقى مع الناس' },
  { id: 'football', label: '⚽ كورة وصحبة', desc: 'كلام في الماتشات والدوري والمنتخب' },
  { id: 'night', label: '🌙 سهر وحكاوي', desc: 'سوالف نص الليل والونس' }
];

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

function ScreenVideoTile({ stream, label, muted = false }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  const handleFullscreen = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitEnterFullscreen) el.webkitEnterFullscreen();
  };

  return (
    <div className="screen-share-tile">
      <div className="screen-share-tile-head">
        <span>🖥️ {label}</span>
        <button
          type="button"
          className="screen-share-fs-btn"
          onClick={handleFullscreen}
          title="تكبير الشاشة"
        >
          <Maximize2 size={13} /> تكبير
        </button>
      </div>
      <video
        ref={videoRef}
        className="screen-share-video"
        autoPlay
        playsInline
        muted={muted}
      />
    </div>
  );
}

export default function VoiceRoomsPanel({ user, activeRoomId, onSelectRoom }) {
  const [joinedRoomId, setJoinedRoomId] = useState(null);
  const [members, setMembers] = useState([]);
  const [micMuted, setMicMuted] = useState(false);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [localScreenStream, setLocalScreenStream] = useState(null);
  const [remoteScreens, setRemoteScreens] = useState([]); // [{ peerUid, stream }]

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // peerUid -> { pc, audioEl, videoSender, pendingIce, remoteDescSet }
  const joinedRoomRef = useRef(null);
  const heartbeatRef = useRef(null);
  const activeMemberUidsRef = useRef(new Set());

  const currentRoom = VOICE_ROOMS.find((r) => r.id === activeRoomId) || VOICE_ROOMS[0];

  const removeRemoteScreen = (peerUid) => {
    setRemoteScreens((prev) => prev.filter((item) => item.peerUid !== peerUid));
  };

  const upsertRemoteScreen = (peerUid, stream) => {
    setRemoteScreens((prev) => {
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
    removeRemoteScreen(peerUid);
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setIsSharingScreen(false);
    for (const entry of peersRef.current.values()) {
      if (entry.videoSender) {
        entry.videoSender.replaceTrack(null).catch(() => {});
      }
    }
  };

  const startScreenShare = async () => {
    setErrorMsg('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('مشاركة الشاشة مدعومة على الكمبيوتر وتطبيق ويندوز ومتصفح Chrome/Edge 🖥️');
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

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      screenStreamRef.current = stream;
      setLocalScreenStream(stream);
      setIsSharingScreen(true);

      videoTrack.onended = () => {
        stopScreenShare();
      };

      for (const entry of peersRef.current.values()) {
        if (entry.videoSender) {
          entry.videoSender.replaceTrack(videoTrack).catch(() => {});
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setErrorMsg('تعذر فتح مشاركة الشاشة على هذا الجهاز.');
      }
    }
  };

  const cleanupAllPeers = () => {
    stopScreenShare();
    for (const uid of Array.from(peersRef.current.keys())) {
      closePeer(uid);
    }
    setRemoteScreens([]);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  };

  const sendSignal = async (roomId, toUid, type, payloadObj) => {
    if (!user || !roomId || !toUid || toUid === user.uid) return;
    try {
      await addDoc(collection(db, 'voiceRooms', roomId, 'signals'), {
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

  const ensurePeer = (roomId, peerUid) => {
    const existing = peersRef.current.get(peerUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    // Pre-negotiate video transceiver so mid-call screen sharing is instant with ZERO audio drop!
    const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
    const activeScreenTrack = screenStreamRef.current?.getVideoTracks?.()[0] || null;
    if (activeScreenTrack) {
      videoTransceiver.sender.replaceTrack(activeScreenTrack).catch(() => {});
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
        track.onunmute = () => {
          upsertRemoteScreen(peerUid, videoStream);
        };
        track.onmute = () => {
          removeRemoteScreen(peerUid);
        };
        track.onended = () => {
          removeRemoteScreen(peerUid);
        };
        if (!track.muted && track.readyState === 'live') {
          upsertRemoteScreen(peerUid, videoStream);
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendSignal(roomId, peerUid, 'ice', {
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex
      });
    };

    return entry;
  };

  const unlockAllAudio = () => {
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

  const leaveVoiceRoom = async (targetRoomId = joinedRoomRef.current) => {
    const rid = targetRoomId;
    joinedRoomRef.current = null;
    setJoinedRoomId(null);
    setMicMuted(false);
    setAudioBlocked(false);
    cleanupAllPeers();
    if (rid && user) {
      try {
        await deleteDoc(doc(db, 'voiceRooms', rid, 'members', user.uid));
      } catch {
        // ignore
      }
    }
  };

  const joinVoiceRoom = async (roomId) => {
    if (!user || joining) return;
    setErrorMsg('');
    setJoining(true);
    try {
      if (joinedRoomRef.current && joinedRoomRef.current !== roomId) {
        await leaveVoiceRoom(joinedRoomRef.current);
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStreamRef.current = stream;

      const now = Date.now();
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';

      await setDoc(doc(db, 'voiceRooms', roomId, 'members', user.uid), {
        uid: user.uid,
        displayName: safeName,
        photoURL: safePhoto,
        muted: false,
        joinedAt: now,
        lastSeen: now
      });

      joinedRoomRef.current = roomId;
      setJoinedRoomId(roomId);
      setMicMuted(false);

      heartbeatRef.current = setInterval(() => {
        if (!joinedRoomRef.current || !user) return;
        updateDoc(doc(db, 'voiceRooms', joinedRoomRef.current, 'members', user.uid), {
          lastSeen: Date.now()
        }).catch(() => {});
      }, 25000);
    } catch (err) {
      console.warn('Voice room join error:', err);
      cleanupAllPeers();
      setErrorMsg('اسمح بالميكروفون عشان تدخل الغرفة الصوتية وتتكلم لايف 🎙️');
    } finally {
      setJoining(false);
    }
  };

  const toggleMic = async () => {
    if (!localStreamRef.current || !joinedRoomId || !user) return;
    const next = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    try {
      await updateDoc(doc(db, 'voiceRooms', joinedRoomId, 'members', user.uid), {
        muted: next,
        lastSeen: Date.now()
      });
    } catch {
      // ignore
    }
  };

  // Subscribe to members of the currently viewed room
  useEffect(() => {
    if (!user || !currentRoom) return;
    const unsub = onSnapshot(
      collection(db, 'voiceRooms', currentRoom.id, 'members'),
      (snap) => {
        const cutoff = Date.now() - 120000;
        const active = snap.docs
          .map((d) => d.data())
          .filter((m) => m && typeof m.lastSeen === 'number' && m.lastSeen >= cutoff)
          .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        setMembers(active);

        if (joinedRoomRef.current === currentRoom.id && localStreamRef.current) {
          const activeUids = new Set(active.map((m) => m.uid));
          activeMemberUidsRef.current = activeUids;
          for (const existingPeerUid of Array.from(peersRef.current.keys())) {
            if (!activeUids.has(existingPeerUid)) {
              closePeer(existingPeerUid);
            }
          }
          active.forEach(async (m) => {
            if (m.uid === user.uid) return;
            if (user.uid < m.uid && !peersRef.current.has(m.uid)) {
              const entry = ensurePeer(currentRoom.id, m.uid);
              try {
                const offer = await entry.pc.createOffer({
                  offerToReceiveAudio: true,
                  offerToReceiveVideo: true
                });
                await entry.pc.setLocalDescription(offer);
                await sendSignal(currentRoom.id, m.uid, 'offer', {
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
      (err) => console.warn('Voice members snapshot error:', err)
    );
    return () => unsub();
  }, [user, currentRoom?.id, joinedRoomId]);

  // Subscribe to incoming WebRTC signals addressed to me in the joined room
  useEffect(() => {
    if (!user || !joinedRoomId) return;
    const q = query(
      collection(db, 'voiceRooms', joinedRoomId, 'signals'),
      where('toUid', '==', user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      snap.docChanges().forEach(async (change) => {
        if (change.type !== 'added') return;
        const sig = change.doc.data();
        deleteDoc(change.doc.ref).catch(() => {});
        if (!sig?.fromUid || !sig?.payload) return;
        if (
          activeMemberUidsRef.current.size > 0 &&
          !activeMemberUidsRef.current.has(sig.fromUid)
        ) {
          return;
        }

        let parsed;
        try {
          parsed = JSON.parse(sig.payload);
        } catch {
          return;
        }

        const entry = ensurePeer(joinedRoomId, sig.fromUid);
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
            await sendSignal(joinedRoomId, sig.fromUid, 'answer', {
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
        } catch (err) {
          console.warn('Voice signal error:', err);
        }
      });
    });
    return () => unsub();
  }, [user, joinedRoomId]);

  useEffect(() => {
    return () => {
      if (joinedRoomRef.current) {
        leaveVoiceRoom(joinedRoomRef.current);
      }
    };
  }, []);

  const isInThisRoom = joinedRoomId === currentRoom.id;

  const getMemberName = (uid) =>
    members.find((m) => m.uid === uid)?.displayName || 'مشارك';

  return (
    <div className="voice-rooms-stage">
      {/* Compact Voice Room Selector Pills */}
      <div className="voice-rooms-pills">
        {VOICE_ROOMS.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`voice-room-pill ${currentRoom.id === r.id ? 'active' : ''} ${joinedRoomId === r.id ? 'live' : ''}`}
            onClick={() => onSelectRoom(r.id)}
          >
            {r.label}
            {joinedRoomId === r.id && <span className="voice-pill-dot">●</span>}
          </button>
        ))}
      </div>

      {/* Main Voice Stage */}
      <div className="voice-room-card">
        <div className="voice-room-hero">
          <div className={`voice-room-badge ${isInThisRoom ? 'live' : ''}`}>
            <Radio size={15} />
            <span>
              {isInThisRoom
                ? isSharingScreen
                  ? 'صوتك وشاشتك لايف الآن (تقدر تخرج بره التطبيق وصوتك شغال) 🖥️🔊'
                  : 'متصل بالصوت لايف 🔊'
                : 'غرفة صوتية بس (مع مشاركة شاشة)'}
            </span>
          </div>
          <h4>{currentRoom.label}</h4>
          <p>{currentRoom.desc}</p>
        </div>

        {/* Live Screen Share Stage (Remote + Local Preview) */}
        {(remoteScreens.length > 0 || localScreenStream) && (
          <div className="screen-share-stage">
            {remoteScreens.map((sc) => (
              <ScreenVideoTile
                key={sc.peerUid}
                stream={sc.stream}
                label={`شاشة ${getMemberName(sc.peerUid)} (لايف)`}
              />
            ))}
            {localScreenStream && (
              <ScreenVideoTile
                stream={localScreenStream}
                label="شاشتك أنت (لايف للغرفة)"
                muted
              />
            )}
          </div>
        )}

        {/* Live Participants Grid */}
        <div className="voice-members-grid">
          {members.length === 0 ? (
            <div className="voice-empty">
              <Headphones size={34} color="#34d399" />
              <span>الغرفة فاضية دلوقتي — اضغط "انضم للصوت" وابدأ الكلام! 🎙️</span>
            </div>
          ) : (
            members.map((m) => (
              <div key={m.uid} className={`voice-member-tile ${m.muted ? 'is-muted' : 'is-speaking'}`}>
                <div className="voice-member-avatar-wrap">
                  {m.photoURL ? (
                    <img src={m.photoURL} alt="" className="voice-member-avatar" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="voice-member-avatar fallback">{String(m.displayName || 'م').slice(0, 1)}</div>
                  )}
                  <span className={`voice-mic-dot ${m.muted ? 'muted' : 'on'}`}>
                    {m.muted ? <MicOff size={11} /> : <Mic size={11} />}
                  </span>
                </div>
                <span className="voice-member-name">
                  {m.displayName} {m.uid === user?.uid ? '(أنت)' : ''}
                </span>
              </div>
            ))
          )}
        </div>

        {errorMsg && <div className="community-error">{errorMsg}</div>}

        {/* Bottom Voice & Screen Share Controls */}
        <div className="voice-room-controls">
          {!isInThisRoom ? (
            <button
              type="button"
              className="voice-ctrl-btn join"
              disabled={joining}
              onClick={() => joinVoiceRoom(currentRoom.id)}
            >
              <Headphones size={18} />
              <span>{joining ? 'جاري فتح الميكروفون...' : 'انضم للغرفة الصوتية 🎙️'}</span>
            </button>
          ) : (
            <>
              {audioBlocked && (
                <button type="button" className="voice-ctrl-btn join" onClick={unlockAllAudio}>
                  <Volume2 size={17} />
                  <span>تشغيل السماعة</span>
                </button>
              )}
              <button
                type="button"
                className={`voice-ctrl-btn ${micMuted ? 'muted' : 'mic-on'}`}
                onClick={toggleMic}
              >
                {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
                <span>{micMuted ? 'افتح المايك' : 'اكتم المايك'}</span>
              </button>
              <button
                type="button"
                className={`voice-ctrl-btn ${isSharingScreen ? 'screen-active' : 'screen'}`}
                onClick={isSharingScreen ? stopScreenShare : startScreenShare}
                title="شارك شاشتك وأنت بتتكلم (صوتك هيفضل شغال حتى لو خرجت بره التطبيق)"
              >
                {isSharingScreen ? <MonitorOff size={18} /> : <Monitor size={18} />}
                <span>{isSharingScreen ? 'إيقاف الشاشة' : 'مشاركة الشاشة'}</span>
              </button>
              <button
                type="button"
                className="voice-ctrl-btn leave"
                onClick={() => leaveVoiceRoom(currentRoom.id)}
              >
                <PhoneOff size={18} />
                <span>خروج</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
