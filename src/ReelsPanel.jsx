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
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { db } from './firebase';

const ADSTERRA_SMARTLINK = 'https://arwf.org/4/437960967760d47d438a2014021143ad';

function extractYouTubeId(input) {
  const raw = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const patterns = [
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/i,
    /youtube\.com\/watch\?[^#]*v=([A-Za-z0-9_-]{11})/i,
    /youtu\.be\/([A-Za-z0-9_-]{11})/i,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/i
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m && m[1]) return m[1];
  }
  return '';
}

function ReelItemCard({
  reel,
  isActive,
  user,
  isOwner,
  onOpenComments,
  onDeleteReel
}) {
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [commentsCount, setCommentsCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const iframeRef = useRef(null);

  useEffect(() => {
    setPaused(false);
    setMuted(false);
  }, [isActive, reel.videoId]);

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

  useEffect(() => {
    if (!user || reel.isStarter) return undefined;
    const unsubLikes = onSnapshot(collection(db, 'reels', reel.id, 'likes'), (snap) => {
      setLikesCount(snap.size);
      setLikedByMe(snap.docs.some((d) => d.id === user.uid));
    });
    const unsubComments = onSnapshot(collection(db, 'reels', reel.id, 'comments'), (snap) => {
      setCommentsCount(snap.size);
    });
    return () => {
      unsubLikes();
      unsubComments();
    };
  }, [user, reel.id, reel.isStarter]);

  const toggleLike = async () => {
    if (!user || reel.isStarter) return;
    const likeRef = doc(db, 'reels', reel.id, 'likes', user.uid);
    try {
      if (likedByMe) {
        await deleteDoc(likeRef);
      } else {
        await setDoc(likeRef, { uid: user.uid, createdAt: Date.now() });
      }
    } catch {
      // ignore
    }
  };

  const canDelete = !reel.isStarter && (isOwner || reel.authorUid === user?.uid);

  return (
    <article className="reel-slide">
      <div className="reel-media-wrap">
        {isActive ? (
          <iframe
            ref={iframeRef}
            className="reel-iframe"
            src={`https://www.youtube.com/embed/${reel.videoId}?autoplay=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&rel=0&playsinline=1&loop=1&playlist=${reel.videoId}&modestbranding=1&enablejsapi=1`}
            title="ChatEGY Reel"
            allow="autoplay; encrypted-media"
          />
        ) : (
          <img
            className="reel-thumb"
            src={`https://i.ytimg.com/vi/${reel.videoId}/hqdefault.jpg`}
            alt=""
            loading="lazy"
          />
        )}

        {/* Native tap shield: prevents accidental YouTube redirects and toggles play/pause like TikTok! */}
        <div
          className="reel-tap-shield"
          role="button"
          tabIndex={0}
          aria-label={paused ? 'تشغيل' : 'إيقاف مؤقت'}
          onClick={togglePlayPause}
          onKeyDown={(e) => e.key === ' ' && togglePlayPause()}
        >
          {paused && (
            <div className="reel-paused-indicator">
              <Play size={34} fill="#fff" />
            </div>
          )}
        </div>
      </div>

      {/* Clean Native ChatEGY Bottom Caption (only for community-posted reels or clean Egyptian tag) */}
      {!reel.isStarter && (
        <div className="reel-overlay-bottom">
          <div className="reel-author-row">
            {reel.authorPhoto ? (
              <img src={reel.authorPhoto} alt="" className="reel-author-avatar" referrerPolicy="no-referrer" />
            ) : (
              <div className="reel-author-avatar fallback">{String(reel.authorName || 'م').slice(0, 1)}</div>
            )}
            <strong>{reel.authorName}</strong>
          </div>
          <p className="reel-caption">{reel.caption}</p>
        </div>
      )}

      {/* Side Actions (Sound, Like, Comment, Delete) */}
      <div className="reel-side-actions">
        <button
          type="button"
          className="reel-action-btn"
          onClick={toggleMute}
          title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {muted ? <VolumeX size={21} /> : <Volume2 size={21} />}
        </button>
        {!reel.isStarter && (
          <>
            <button
              type="button"
              className={`reel-action-btn ${likedByMe ? 'liked' : ''}`}
              onClick={toggleLike}
              title="إعجاب"
            >
              <Heart size={22} fill={likedByMe ? '#fb7185' : 'none'} />
              <span>{likesCount}</span>
            </button>
            <button
              type="button"
              className="reel-action-btn"
              onClick={() => onOpenComments(reel)}
              title="التعليقات"
            >
              <MessageCircle size={22} />
              <span>{commentsCount}</span>
            </button>
          </>
        )}
        {canDelete && (
          <button
            type="button"
            className="reel-action-btn danger"
            onClick={() => onDeleteReel(reel.id)}
            title="حذف الريل"
          >
            <Trash2 size={19} />
          </button>
        )}
      </div>
    </article>
  );
}

function ReelSponsorAdSlide() {
  return (
    <article className="reel-slide reel-ad-slide">
      <div className="reel-ad-card">
        <span className="reel-ad-badge">
          <Sparkles size={13} /> إعلان ممول • يدعم استمرار ChatEGY مجاناً
        </span>
        <h3>🔥 عرض خاص ومفاجأة لمتابعي شات إيجي!</h3>
        <p>
          اضغط تحت لمشاهدة عرض الراعي الرسمي — كل مشاهدة بتساعدنا نطور ChatEGY ونخلي كل المميزات مجانية ليكم ❤️🇪🇬
        </p>
        <a
          href={ADSTERRA_SMARTLINK}
          target="_blank"
          rel="noopener noreferrer"
          className="reel-ad-cta"
        >
          <ExternalLink size={17} />
          <span>شاهد العرض الآن</span>
        </a>
        <span className="reel-ad-skip-hint">اسحب لفوق لتكملة الريلز ↑</span>
      </div>
    </article>
  );
}

export default function ReelsPanel({ user, isOwner }) {
  const [reels, setReels] = useState([]);
  const [egyptianReels, setEgyptianReels] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [publishOpen, setPublishOpen] = useState(false);
  const [videoInput, setVideoInput] = useState('');
  const [captionInput, setCaptionInput] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Comments drawer
  const [commentReel, setCommentReel] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const feedRef = useRef(null);

  const loadEgyptianReels = async (refresh = false) => {
    setLoadingFeed(true);
    try {
      const resp = await fetch(`/api/egyptian-reels${refresh ? '?refresh=1' : ''}`);
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.reels)) {
        setEgyptianReels(data.reels);
      }
    } catch {
      // ignore
    } finally {
      setLoadingFeed(false);
    }
  };

  useEffect(() => {
    loadEgyptianReels(false);
  }, []);

  // Subscribe to community reels
  useEffect(() => {
    if (!user) return undefined;
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReels(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.warn('Reels snapshot error:', err)
    );
    return () => unsub();
  }, [user]);

  // Subscribe to comments when comments drawer is open
  useEffect(() => {
    if (!user || !commentReel || commentReel.isStarter) {
      setComments([]);
      return undefined;
    }
    const q = query(
      collection(db, 'reels', commentReel.id, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(q, (snap) => {
      setComments(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [user, commentReel]);

  // Interleave an in-feed Sponsor Ad card after every 3 reels!
  const feedItems = useMemo(() => {
    const seenIds = new Set(reels.map((r) => r.videoId));
    const merged = [
      ...reels,
      ...egyptianReels.filter((r) => !seenIds.has(r.videoId))
    ];
    const out = [];
    merged.forEach((r, idx) => {
      out.push({ kind: 'reel', key: r.id || r.videoId, reel: r });
      if ((idx + 1) % 3 === 0) {
        out.push({ kind: 'ad', key: `ad-after-${idx}` });
      }
    });
    return out;
  }, [reels, egyptianReels]);

  // Track currently visible slide on scroll
  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < feedItems.length) {
      setActiveIndex(idx);
    }
  };

  const scrollToSlide = (nextIdx) => {
    const el = feedRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(feedItems.length - 1, nextIdx));
    el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    setActiveIndex(clamped);
  };

  const handlePublishReel = async (e) => {
    e?.preventDefault();
    if (!user || publishing) return;
    const rawInput = videoInput.trim();
    const caption = captionInput.trim().slice(0, 160);
    if (!rawInput || !caption) {
      setErrorMsg('اكتب رابط فيديو يوتيوب (أو اسم الفيديو) ووصف قصير للريل.');
      return;
    }
    setPublishing(true);
    setErrorMsg('');
    try {
      let videoId = extractYouTubeId(rawInput);
      // If user typed a title instead of a URL, search YouTube via /api/search-song!
      if (!videoId) {
        const resp = await fetch('/api/search-song', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: rawInput })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.videoId) {
          videoId = data.videoId;
        }
      }
      if (!videoId) {
        setErrorMsg('حط رابط YouTube Shorts أو YouTube صحيح (أو اكتب اسم الفيديو عشان نجيبه).');
        return;
      }

      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';

      await addDoc(collection(db, 'reels'), {
        videoId,
        caption,
        authorUid: user.uid,
        authorName: safeName,
        authorPhoto: safePhoto,
        createdAt: Date.now()
      });

      setVideoInput('');
      setCaptionInput('');
      setPublishOpen(false);
      scrollToSlide(0);
    } catch (err) {
      console.warn('Publish reel error:', err);
      setErrorMsg('تعذر نشر الريل حالياً، جرب تاني.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteReel = async (reelId) => {
    try {
      await deleteDoc(doc(db, 'reels', reelId));
    } catch {
      // ignore
    }
  };

  const handleSendComment = async (e) => {
    e?.preventDefault();
    const clean = commentDraft.trim().slice(0, 300);
    if (!clean || !user || !commentReel || sendingComment) return;
    setSendingComment(true);
    try {
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      await addDoc(collection(db, 'reels', commentReel.id, 'comments'), {
        authorUid: user.uid,
        authorName: safeName,
        authorPhoto: safePhoto,
        text: clean,
        createdAt: Date.now()
      });
      setCommentDraft('');
    } catch {
      // ignore
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <div className="reels-stage">
      {/* Floating Top Overlay Controls */}
      <div className="reels-top-controls">
        <div className="reels-nav-btns">
          <button
            type="button"
            className="reels-mini-btn"
            onClick={() => {
              loadEgyptianReels(true);
              scrollToSlide(0);
            }}
            disabled={loadingFeed}
            title="تحديث الريلز المصرية"
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            className="reels-mini-btn"
            onClick={() => scrollToSlide(activeIndex - 1)}
            disabled={activeIndex <= 0}
            title="الريل السابق"
          >
            <ChevronUp size={16} />
          </button>
          <button
            type="button"
            className="reels-mini-btn"
            onClick={() => scrollToSlide(activeIndex + 1)}
            disabled={activeIndex >= feedItems.length - 1}
            title="الريل التالي"
          >
            <ChevronDown size={16} />
          </button>
          <button
            type="button"
            className="reels-publish-btn"
            onClick={() => setPublishOpen(true)}
          >
            <Plus size={14} />
            <span>نشر ريل</span>
          </button>
        </div>
      </div>

      {/* Vertical Snap-Scroll Reels Feed */}
      <div ref={feedRef} className="reels-feed" onScroll={handleFeedScroll}>
        {feedItems.length === 0 ? (
          <div className="reel-slide">
            <div className="community-empty">
              {loadingFeed ? 'جاري تحميل أحدث الريلز المصرية الحقيقية 🇪🇬🎬...' : 'اضغط تحديث لتحميل الريلز!'}
            </div>
          </div>
        ) : (
          feedItems.map((item, idx) =>
            item.kind === 'ad' ? (
              <ReelSponsorAdSlide key={item.key} />
            ) : (
              <ReelItemCard
                key={item.key}
                reel={item.reel}
                isActive={idx === activeIndex}
                user={user}
                isOwner={isOwner}
                onOpenComments={(r) => setCommentReel(r)}
                onDeleteReel={handleDeleteReel}
              />
            )
          )
        )}
      </div>

      {/* Publish Reel Modal */}
      {publishOpen && (
        <div className="reels-sheet-backdrop" onClick={() => setPublishOpen(false)}>
          <form
            className="reels-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePublishReel}
          >
            <div className="reels-sheet-head">
              <h4>🎬 نشر ريل جديد لكل الناس</h4>
              <button type="button" className="icon-btn" onClick={() => setPublishOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              className="community-input"
              placeholder="رابط YouTube Shorts / YouTube أو اكتب اسم الفيديو..."
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
            />
            <input
              type="text"
              className="community-input"
              placeholder="اكتب وصف حلو للريل (مثال: أجمد لقطة في الجيم 🔥)..."
              value={captionInput}
              maxLength={160}
              onChange={(e) => setCaptionInput(e.target.value)}
            />
            {errorMsg && <div className="community-error">{errorMsg}</div>}
            <button type="submit" className="btn-primary" disabled={publishing}>
              {publishing ? 'جاري النشر...' : 'نشر الريل الآن 🚀'}
            </button>
          </form>
        </div>
      )}

      {/* Comments Drawer */}
      {commentReel && (
        <div className="reels-sheet-backdrop" onClick={() => setCommentReel(null)}>
          <div className="reels-sheet comments-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reels-sheet-head">
              <h4>💬 التعليقات ({comments.length})</h4>
              <button type="button" className="icon-btn" onClick={() => setCommentReel(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="reels-comments-list">
              {comments.length === 0 ? (
                <div className="community-empty">كن أول واحد يكتب تعليق على الريل ده! 💬</div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="reel-comment-row">
                    <strong>{c.authorName}:</strong> <span>{c.text}</span>
                  </div>
                ))
              )}
            </div>
            <form className="community-composer" onSubmit={handleSendComment}>
              <input
                type="text"
                className="community-input"
                placeholder="اكتب تعليقك..."
                value={commentDraft}
                maxLength={300}
                onChange={(e) => setCommentDraft(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={sendingComment || !commentDraft.trim()}>
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
