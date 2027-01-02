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
  Bot,
  Heart,
  Home,
  MessageCircle,
  MessageSquare,
  Pause,
  Play,
  Send,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { db } from './firebase';

const WATCH_CATEGORIES = [
  { id: 'all', label: '🔥 الكل' },
  { id: 'islamic', label: '🕌 الدين الإسلامي' },
  { id: 'anime', label: '⛩️ أنمي' },
  { id: 'ai', label: '🤖 ذكاء اصطناعي' },
  { id: 'music', label: '🎵 أغاني' },
  { id: 'action', label: '💥 أكشن' },
  { id: 'tiktok', label: '📱 تيك توك' },
  { id: 'movies', label: '🎬 أفلام' },
  { id: 'cars', label: '🏎️ عربيات' },
  { id: 'football', label: '⚽ كورة' },
  { id: 'gaming', label: '🎮 جيمنج' },
  { id: 'comedy', label: '😂 كوميدي' }
];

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
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [reels, setReels] = useState([]);
  const [egyptianReels, setEgyptianReels] = useState([]);
  const [joinedParty, setJoinedParty] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showChat, setShowChat] = useState(true);
  const [chatMsgs, setChatMsgs] = useState([]);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Native ChatEGY Likes & Comments for the active shared Reel!
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [reelComments, setReelComments] = useState([]);
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);
  const [reelCommentDraft, setReelCommentDraft] = useState('');
  const [sendingReelComment, setSendingReelComment] = useState(false);

  // Ask ChatEGY AI about the active shared Reel!
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMsgs, setAiMsgs] = useState([]);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const handleAskWatchReelAi = async (qOverride) => {
    const cleanQ = String(qOverride ?? aiQuestion).trim().slice(0, 600);
    if (!cleanQ || !party?.videoId || aiBusy) return;
    setAiBusy(true);
    setAiQuestion('');
    setAiMsgs((prev) => [...prev, { role: 'user', text: cleanQ }]);
    try {
      const r = await fetch('/api/reel-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: cleanQ,
          videoId: party.videoId,
          caption: party.caption || '',
          category: selectedCategory
        })
      });
      const data = await r.json().catch(() => ({}));
      setAiMsgs((prev) => [
        ...prev,
        { role: 'ai', text: data?.reply || data?.error || 'تعذر تحليل الفيديو دلوقتي، جرب تاني!' }
      ]);
    } catch {
      setAiMsgs((prev) => [...prev, { role: 'ai', text: 'حصل تقطع لحظي في الشبكة — جرب تاني!' }]);
    } finally {
      setAiBusy(false);
    }
  };

  const iframeRef = useRef(null);
  const touchStartYRef = useRef(0);
  const wheelLockRef = useRef(0);
  const chatEndRef = useRef(null);
  const pageRef = useRef(0);
  const seenIdsRef = useRef(new Set());

  const fetchMoreCategoryReels = async (catId = selectedCategory, replace = false) => {
    try {
      const targetPage = replace ? Math.floor(Math.random() * 5) : pageRef.current;
      const exclude = Array.from(seenIdsRef.current).slice(-100).join(',');
      const url = `/api/egyptian-reels?category=${encodeURIComponent(catId)}&page=${targetPage}${
        replace ? '&refresh=1' : ''
      }${exclude ? `&exclude=${encodeURIComponent(exclude)}` : ''}`;
      const r = await fetch(url);
      const d = await r.json().catch(() => ({}));
      if (Array.isArray(d?.reels) && d.reels.length > 0) {
        pageRef.current = typeof d.nextPage === 'number' ? d.nextPage : targetPage + 1;
        setEgyptianReels((prev) => {
          if (replace) return d.reels;
          const seen = new Set(prev.map((x) => x.videoId));
          const fresh = d.reels.filter((x) => x?.videoId && !seen.has(x.videoId));
          return [...prev, ...fresh];
        });
        return d.reels;
      }
    } catch {
      // ignore
    }
    return [];
  };

  useEffect(() => {
    fetchMoreCategoryReels(selectedCategory, true);
  }, [selectedCategory]);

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
          seenIdsRef.current.add(d.videoId);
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
    const merged = selectedCategory === 'all' ? [...egyptianReels, ...reels] : [...egyptianReels];
    const seen = new Set();
    const unique = [];
    for (const item of merged) {
      if (!item?.videoId || seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      unique.push(item);
    }
    return unique.length > 0 ? unique : FALLBACK_REELS;
  }, [reels, egyptianReels, selectedCategory]);

  useEffect(() => {
    setJoinedParty(false);
  }, [docId, collectionName]);

  useEffect(() => {
    if (forceOpen) setJoinedParty(true);
  }, [forceOpen]);

  const partyKey = party ? `${party.videoId}_${party.updatedAt}` : '';
  const isVisible = Boolean(forceOpen || (party && joinedParty));
  const interactionKey =
    party?.videoId && /^[A-Za-z0-9_-]{11}$/.test(party.videoId) ? `yt_${party.videoId}` : '';

  // Subscribe to native ChatEGY Likes & Comments for the current shared Reel!
  useEffect(() => {
    if (!isVisible || !user || !interactionKey) {
      setLikesCount(0);
      setLikedByMe(false);
      setReelComments([]);
      return undefined;
    }
    const unsubLikes = onSnapshot(
      collection(db, 'reelInteractions', interactionKey, 'likes'),
      (snap) => {
        setLikesCount(snap.size);
        setLikedByMe(snap.docs.some((d) => d.id === user.uid));
      },
      () => {}
    );
    const q = query(
      collection(db, 'reelInteractions', interactionKey, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsubComments = onSnapshot(
      q,
      (snap) => {
        setReelComments(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => {
      unsubLikes();
      unsubComments();
    };
  }, [isVisible, user, interactionKey]);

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
      setJoinedParty(true);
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

  const autoNextKeyRef = useRef('');

  // Auto-advance to the next Reel together when the current YouTube Reel ends!
  useEffect(() => {
    if (!isVisible || !party?.videoId) return undefined;
    const onMessage = (ev) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) return;
      try {
        const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        const ended =
          (data?.event === 'onStateChange' && data?.info === 0) ||
          (data?.event === 'infoDelivery' && data?.info?.playerState === 0);
        if (ended && autoNextKeyRef.current !== partyKey && playlist.length > 1) {
          autoNextKeyRef.current = partyKey;
          const idx = playlist.findIndex((r) => r.videoId === party.videoId);
          const next = playlist[(Math.max(0, idx) + 1) % playlist.length];
          if (next?.videoId) publishWatchReel(next.videoId, next.caption);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isVisible, partyKey, party?.videoId, playlist]);

  if (!party && !forceOpen) return null;
  if (party && !isVisible) {
    return (
      <div className="watch-party-mini-bar">
        <span>🎬 ريلز سوا شغالة دلوقتي</span>
        <button
          type="button"
          className="community-match-action accept"
          onClick={() => setJoinedParty(true)}
        >
          شوف معاه 🎬
        </button>
      </div>
    );
  }

  const currentIdx = party ? playlist.findIndex((r) => r.videoId === party.videoId) : 0;
  const nextReelObj = playlist.length > 1 ? playlist[(Math.max(0, currentIdx) + 1) % playlist.length] : null;

  const stepReel = (delta) => {
    if (playlist.length === 0) return;
    const base = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (base + delta + playlist.length) % playlist.length;
    if (nextIdx >= playlist.length - 3) {
      fetchMoreCategoryReels(selectedCategory, false);
    }
    const target = playlist[nextIdx];
    publishWatchReel(target.videoId, target.caption);
  };

  const handleSelectCategory = async (catId) => {
    setSelectedCategory(catId);
    const fresh = await fetchMoreCategoryReels(catId, true);
    if (fresh.length > 0 && fresh[0]?.videoId) {
      publishWatchReel(fresh[0].videoId, fresh[0].caption);
    }
  };

  const handleRefreshReels = async () => {
    const fresh = await fetchMoreCategoryReels(selectedCategory, true);
    const target = fresh[0] || playlist[Math.floor(Math.random() * playlist.length)];
    if (target?.videoId) publishWatchReel(target.videoId, target.caption);
  };

  const toggleReelLike = async (e) => {
    e.stopPropagation();
    if (!user || !interactionKey) return;
    const likeRef = doc(db, 'reelInteractions', interactionKey, 'likes', user.uid);
    try {
      if (likedByMe) await deleteDoc(likeRef);
      else await setDoc(likeRef, { uid: user.uid, createdAt: Date.now() });
    } catch {
      // ignore
    }
  };

  const handleSendReelComment = async (e) => {
    e.preventDefault();
    const clean = reelCommentDraft.trim().slice(0, 300);
    if (!clean || !user || !interactionKey || sendingReelComment) return;
    setSendingReelComment(true);
    try {
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      await addDoc(collection(db, 'reelInteractions', interactionKey, 'comments'), {
        authorUid: user.uid,
        authorName: safeName,
        authorPhoto: safePhoto,
        text: clean,
        createdAt: Date.now()
      });
      setReelCommentDraft('');
    } catch {
      // ignore
    } finally {
      setSendingReelComment(false);
    }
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
    setJoinedParty(false);
    try {
      await deleteDoc(doc(db, collectionName, docId, 'watchParty', 'active'));
    } catch {
      // ignore
    }
    onCloseLocal?.();
  };

  const handleBackToChat = (e) => {
    e?.stopPropagation();
    setJoinedParty(false);
    onCloseLocal?.();
  };

  const handleTouchStart = (e) => {
    touchStartYRef.current = e.touches?.[0]?.clientY || 0;
  };

  const handleTouchEnd = (e) => {
    if (commentsDrawerOpen) return;
    const endY = e.changedTouches?.[0]?.clientY || 0;
    const diff = touchStartYRef.current - endY;
    if (Math.abs(diff) > 55) {
      stepReel(diff > 0 ? 1 : -1);
    }
  };

  const handleWheel = (e) => {
    if (commentsDrawerOpen) return;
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
      {/* Floating Translucent Categories Pill Bar (overlays top of full-screen video!) */}
      <div className="reels-category-float-bar" onClick={(e) => e.stopPropagation()}>
        {WATCH_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`reels-cat-pill ${selectedCategory === cat.id ? 'active' : ''}`}
            onClick={() => handleSelectCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Pure Full-Screen Video Stage (zero YouTube branding/chrome) */}
      <div className="watch-party-fs-stage" onClick={togglePlayPause}>
        {party?.videoId && (
          <iframe
            ref={iframeRef}
            key={partyKey}
            className="watch-party-fs-iframe"
            src={`https://www.youtube.com/embed/${party.videoId}?autoplay=1&enablejsapi=1&controls=0&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0`}
            title="Watch Reels Together"
            allow="autoplay; encrypted-media; picture-in-picture"
            onLoad={() => {
              try {
                iframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({ event: 'listening' }),
                  '*'
                );
              } catch {
                // ignore
              }
            }}
          />
        )}
        {/* Preload next Reel silently offscreen so swiping is instant like TikTok! */}
        {nextReelObj?.videoId && nextReelObj.videoId !== party?.videoId && (
          <iframe
            key={`preload-${nextReelObj.videoId}`}
            src={`https://www.youtube.com/embed/${nextReelObj.videoId}?autoplay=0&controls=0&rel=0&playsinline=1&modestbranding=1&enablejsapi=1`}
            title="Preload Next Reel"
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
          />
        )}
        <div className="watch-party-fs-tap-shield" />

        {paused && (
          <div className="watch-party-fs-center-icon">
            <Play size={44} fill="#fff" color="#fff" />
          </div>
        )}
      </div>

      {/* Native ChatEGY Side Actions (Likes ❤️ + Comments 💬) right inside Watch Reels Together! */}
      {interactionKey && (
        <div className="reel-side-actions watch-party-side-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`reel-action-btn ${likedByMe ? 'liked' : ''}`}
            onClick={toggleReelLike}
            title="لايك ChatEGY"
          >
            <Heart size={22} fill={likedByMe ? '#fb7185' : 'none'} />
            <span>{likesCount}</span>
          </button>
          <button
            type="button"
            className="reel-action-btn"
            onClick={() => setCommentsDrawerOpen(true)}
            title="تعليقات ChatEGY"
          >
            <MessageSquare size={21} />
            <span>{reelComments.length}</span>
          </button>
          <button
            type="button"
            className="reel-action-btn ai-reel-btn"
            onClick={() => {
              setAiMsgs([]);
              setAiOpen(true);
            }}
            title="اسأل شات إيجي AI عن الفيديو ده"
          >
            <Bot size={21} />
            <span>اسأل AI</span>
          </button>
        </div>
      )}

      {/* Floating Live Friend Chat Overlay (transparent over full-screen video!) */}
      {showChat && !commentsDrawerOpen && (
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

      {/* Minimal Floating Controls at the very bottom */}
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
          title={showChat ? 'إخفاء شات صاحبك' : 'إظهار شات صاحبك'}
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

      {/* Native ChatEGY Comments Drawer inside Watch Reels Together! */}
      {commentsDrawerOpen && (
        <div className="reels-sheet-backdrop" onClick={() => setCommentsDrawerOpen(false)}>
          <div className="reels-sheet comments-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reels-sheet-head">
              <h4>💬 تعليقات شات إيجي ({reelComments.length})</h4>
              <button type="button" className="icon-btn" onClick={() => setCommentsDrawerOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="reels-comments-list">
              {reelComments.length === 0 ? (
                <div className="community-empty">كن أول واحد يعلق على الريل ده في شات إيجي! 💬</div>
              ) : (
                reelComments.map((c) => (
                  <div key={c.id} className="reel-comment-row">
                    <strong>{c.authorName}:</strong> <span>{c.text}</span>
                  </div>
                ))
              )}
            </div>
            <form className="community-composer" onSubmit={handleSendReelComment}>
              <input
                type="text"
                className="community-input"
                placeholder="اكتب تعليقك على الريل..."
                value={reelCommentDraft}
                maxLength={300}
                onChange={(e) => setReelCommentDraft(e.target.value)}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={sendingReelComment || !reelCommentDraft.trim()}
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Ask ChatEGY AI about the active shared Reel! */}
      {aiOpen && (
        <div className="reels-sheet-backdrop" onClick={() => setAiOpen(false)}>
          <div className="reels-sheet comments-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reels-sheet-head">
              <h4>🤖 اسأل شات إيجي AI عن الفيديو ده</h4>
              <button type="button" className="icon-btn" onClick={() => setAiOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="reel-ai-quick-chips">
              <button
                type="button"
                className="reel-ai-chip"
                disabled={aiBusy}
                onClick={() => handleAskWatchReelAi('إيه اللي بيحصل في الفيديو ده؟ اشرحهولي بسرعة!')}
              >
                👀 إيه اللي في الفيديو ده؟
              </button>
              <button
                type="button"
                className="reel-ai-chip"
                disabled={aiBusy}
                onClick={() => handleAskWatchReelAi('اسم الفيلم أو الأنمي أو الشخصية إيه؟')}
              >
                🔍 اسم العمل / الشخصية؟
              </button>
            </div>
            <div className="reels-comments-list">
              {aiMsgs.length === 0 ? (
                <div className="community-empty">أنا شايف الفيديو اللي بتتفرجوا عليه سوا دلوقتي 👀✨ — اسألني أي حاجة!</div>
              ) : (
                aiMsgs.map((m, i) => (
                  <div key={i} className={`reel-comment-row ${m.role === 'ai' ? 'ai-reel-reply' : ''}`}>
                    <strong>{m.role === 'ai' ? 'شات إيجي AI 🤖:' : 'أنت:'}</strong>{' '}
                    <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
                  </div>
                ))
              )}
              {aiBusy && <div className="community-empty">شات إيجي بيشوف الفيديو وبيفكر... 🤖✨</div>}
            </div>
            <form
              className="community-composer"
              onSubmit={(e) => {
                e.preventDefault();
                handleAskWatchReelAi();
              }}
            >
              <input
                type="text"
                className="community-input"
                placeholder="اسأل شات إيجي عن الفيديو ده..."
                value={aiQuestion}
                maxLength={500}
                onChange={(e) => setAiQuestion(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={aiBusy || !aiQuestion.trim()}>
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
