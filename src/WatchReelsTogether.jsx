import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc
} from 'firebase/firestore';
import {
  ArrowRight,
  Home,
  MessageCircle,
  Pause,
  Play,
  Send,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { db } from './firebase';

const FALLBACK_REELS = [
  { videoId: 'b7QlX3yR2xs', caption: '🎬 ريلز سوا على شات إيجي!' },
  { videoId: 'dQw4w9WgXcQ', caption: '🎵 شغّل وقلّب الريلز مع أصحابك لايف!' },
  { videoId: 'jNQXAC9IVRw', caption: '🎮 شارك اللحظة مع شلتك!' }
];

export default function WatchReelsTogether({
  user,
  isOwner = false,
  collectionName,
  docId,
  forceOpen,
  onCloseLocal
}) {
  const [party, setParty] = useState(null);
  const [reels, setReels] = useState([]);
  const [egyptianReels, setEgyptianReels] = useState([]);
  const [hiddenKey, setHiddenKey] = useState('');
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showChat, setShowChat] = useState(true);
  const [chatMsgs, setChatMsgs] = useState([]);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const iframeRef = useRef(null);
  const touchStartYRef = useRef(0);
  const wheelLockRef = useRef(0);
  const chatEndRef = useRef(null);

  const fetchMoreEgyptianReels = async (replace = false) => {
    try {
      const r = await fetch(`/api/egyptian-reels?t=${Date.now()}`);
      const d = await r.json().catch(() => ({}));
      if (Array.isArray(d?.reels) && d.reels.length > 0) {
        setEgyptianReels((prev) => {
          if (replace) return d.reels;
          const seen = new Set(prev.map((x) => x.videoId));
          const fresh = d.reels.filter((x) => x?.videoId && !seen.has(x.videoId));
          return [...prev, ...fresh];
        });
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchMoreEgyptianReels(true);
  }, []);

  // Subscribe to synchronized watchParty/active
  useEffect(() => {
    if (!user || !collectionName || !docId) {
      setParty(null);
      return undefined;
    }
    const unsub = onSnapshot(
      doc(db, collectionName, docId, 'watchParty', 'active'),
      (snap) => {
        if (!snap.exists()) {
          setParty(null);
          return;
        }
        const d = snap.data();
        if (d?.videoId) {
          setParty(d);
          setPaused(false);
        } else {
          setParty(null);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user, collectionName, docId]);

  // Subscribe to community reels catalog for synchronized flipping
  useEffect(() => {
    if (!user) return undefined;
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReels(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((r) => Boolean(r.videoId))
        );
      },
      () => {}
    );
    return () => unsub();
  }, [user]);

  const playlist = useMemo(() => {
    const merged = [...egyptianReels, ...reels];
    const seen = new Set();
    const unique = [];
    for (const item of merged) {
      if (!item?.videoId || seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      unique.push(item);
    }
    return unique.length > 0 ? unique : FALLBACK_REELS;
  }, [reels, egyptianReels]);

  const partyKey = party ? `${party.videoId}_${party.updatedAt}` : '';
  const isHidden = Boolean(partyKey && hiddenKey === partyKey);
  const isVisible = Boolean((party && !isHidden) || forceOpen);

  // Subscribe to live friend/group chat messages while full-screen Watch Party is open!
  useEffect(() => {
    if (!isVisible || !user || !collectionName || !docId) {
      setChatMsgs([]);
      return undefined;
    }
    const q = query(
      collection(db, collectionName, docId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
        setChatMsgs(list);
      },
      () => {}
    );
    return () => unsub();
  }, [isVisible, user, collectionName, docId]);

  useEffect(() => {
    if (showChat && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatMsgs.length, showChat]);

  const publishWatchReel = async (videoId, caption) => {
    if (!user || !collectionName || !docId || !videoId) return;
    const safeName = String(user.displayName || 'صاحبك').trim().slice(0, 60) || 'صاحبك';
    try {
      await setDoc(doc(db, collectionName, docId, 'watchParty', 'active'), {
        videoId,
        caption: String(caption || '🎬 ريل لايف سوا').trim().slice(0, 160) || '🎬 ريل لايف سوا',
        updatedByUid: user.uid,
        updatedByName: safeName,
        updatedAt: Date.now()
      });
      setHiddenKey('');
    } catch (err) {
      console.warn('Watch party update error:', err);
    }
  };

  // Auto-start first reel when user clicks "🎬 ريلز سوا" and no watch party is active yet
  useEffect(() => {
    if (forceOpen && !party && playlist.length > 0 && user && docId) {
      publishWatchReel(playlist[0].videoId, playlist[0].caption);
    }
  }, [forceOpen, party, playlist.length]);

  if (!party && !forceOpen) return null;
  if (party && isHidden && !forceOpen) {
    return (
      <div className="watch-party-mini-bar">
        <span>🎬 صاحبك فاتح ريلز سوا دلوقتي</span>
        <button
          type="button"
          className="community-match-action accept"
          onClick={() => setHiddenKey('')}
        >
          شوف معاه 🎬
        </button>
      </div>
    );
  }

  const currentIdx = party
    ? playlist.findIndex((r) => r.videoId === party.videoId)
    : 0;

  const stepReel = (delta) => {
    if (playlist.length === 0) return;
    const base = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (base + delta + playlist.length) % playlist.length;
    if (nextIdx >= playlist.length - 3) {
      fetchMoreEgyptianReels(false);
    }
    const target = playlist[nextIdx];
    publishWatchReel(target.videoId, target.caption);
  };

  const handleRefreshReels = async () => {
    await fetchMoreEgyptianReels(true);
    const randomIdx = Math.floor(Math.random() * playlist.length);
    const target = playlist[randomIdx] || playlist[0];
    if (target?.videoId) publishWatchReel(target.videoId, target.caption);
  };

  const postPlayerCmd = (func) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args: [] }),
        '*'
      );
    } catch {
      // ignore
    }
  };

  const togglePlayPause = () => {
    if (paused) {
      postPlayerCmd('playVideo');
      setPaused(false);
    } else {
      postPlayerCmd('pauseVideo');
      setPaused(true);
    }
  };

  const toggleMute = (e) => {
    e.stopPropagation();
    if (muted) {
      postPlayerCmd('unMute');
      setMuted(false);
    } else {
      postPlayerCmd('mute');
      setMuted(true);
    }
  };

  const stopForEveryone = async (e) => {
    e?.stopPropagation();
    try {
      await deleteDoc(doc(db, collectionName, docId, 'watchParty', 'active'));
    } catch {
      // ignore
    }
    onCloseLocal?.();
  };

  const handleBackToChat = (e) => {
    e?.stopPropagation();
    setHiddenKey(partyKey);
    onCloseLocal?.();
  };

  const handleTouchStart = (e) => {
    touchStartYRef.current = e.touches?.[0]?.clientY || 0;
  };

  const handleTouchEnd = (e) => {
    const endY = e.changedTouches?.[0]?.clientY || 0;
    const diff = touchStartYRef.current - endY;
    if (Math.abs(diff) > 55) {
      stepReel(diff > 0 ? 1 : -1);
    }
  };

  const handleWheel = (e) => {
    const now = Date.now();
    if (now - wheelLockRef.current < 650) return;
    if (Math.abs(e.deltaY) > 35) {
      wheelLockRef.current = now;
      stepReel(e.deltaY > 0 ? 1 : -1);
    }
  };

  const handleSendLiveChat = async (e) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean || !user || !collectionName || !docId || sendingChat) return;
    setSendingChat(true);
    try {
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      await addDoc(collection(db, collectionName, docId, 'messages'), {
        senderId: user.uid,
        senderName: safeName,
        senderPhoto: safePhoto,
        isOwner: Boolean(isOwner),
        isAi: false,
        text: clean.slice(0, 500),
        createdAt: Date.now()
      });
      setChatDraft('');
    } catch {
      // ignore
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <div
      className="watch-party-fullscreen"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
    >
      {/* Pure Full-Screen Video Stage (zero YouTube branding/chrome) */}
      <div className="watch-party-fs-stage" onClick={togglePlayPause}>
        {party?.videoId && (
          <iframe
            ref={iframeRef}
            key={partyKey}
            className="watch-party-fs-iframe"
            src={`https://www.youtube.com/embed/${party.videoId}?autoplay=1&enablejsapi=1&controls=0&rel=0&playsinline=1&loop=1&playlist=${party.videoId}&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0`}
            title="Watch Reels Together"
            allow="autoplay; encrypted-media; picture-in-picture"
          />
        )}
        <div className="watch-party-fs-tap-shield" />

        {paused && (
          <div className="watch-party-fs-center-icon">
            <Play size={44} fill="#fff" color="#fff" />
          </div>
        )}
      </div>

      {/* Floating Live Friend Chat Overlay (transparent over full-screen video!) */}
      {showChat && (
        <div className="watch-party-fs-chat" onClick={(e) => e.stopPropagation()}>
          <div className="watch-party-fs-chat-list">
            {chatMsgs.slice(-5).map((m) => (
              <div
                key={m.id}
                className={`watch-party-fs-msg ${m.senderId === user?.uid ? 'mine' : ''}`}
              >
                <span className="watch-party-fs-msg-name">{m.senderName}:</span>
                <span className="watch-party-fs-msg-text">{m.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form className="watch-party-fs-chat-form" onSubmit={handleSendLiveChat}>
            <input
              type="text"
              className="watch-party-fs-chat-input"
              placeholder="اتكلم مع صاحبك وإنتوا بتتفرجوا..."
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              maxLength={400}
            />
            <button
              type="submit"
              className="watch-party-fs-send-btn"
              disabled={sendingChat || !chatDraft.trim()}
              title="إرسال"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {/* Minimal Floating Controls at the very bottom (matching regular Reels!) */}
      <div className="watch-party-fs-controls" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="watch-party-fs-fab"
          onClick={handleRefreshReels}
          title="تحديث الريلز"
        >
          <Home size={18} />
        </button>
        <button
          type="button"
          className="watch-party-fs-fab"
          onClick={togglePlayPause}
          title={paused ? 'تشغيل' : 'إيقاف مؤقت'}
        >
          {paused ? <Play size={18} /> : <Pause size={18} />}
        </button>
        <button
          type="button"
          className="watch-party-fs-fab"
          onClick={toggleMute}
          title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          className={`watch-party-fs-fab ${showChat ? 'active' : ''}`}
          onClick={() => setShowChat((v) => !v)}
          title={showChat ? 'إخفاء الشات' : 'إظهار الشات'}
        >
          <MessageCircle size={18} />
        </button>
        <button
          type="button"
          className="watch-party-fs-fab"
          onClick={handleBackToChat}
          title="رجوع للشات"
        >
          <ArrowRight size={18} />
        </button>
        <button
          type="button"
          className="watch-party-fs-fab danger"
          onClick={stopForEveryone}
          title="إنهاء الريلز للكل"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
