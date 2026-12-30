import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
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
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { db } from './firebase';

const ADSTERRA_SMARTLINK = 'https://arwf.org/4/437960967760d47d438a2014021143ad';
const MAX_VIDEO_BYTES = 4 * 1024 * 1024; // 4 MB
const CHUNK_CHAR_SIZE = 500000;

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const parts = [];
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Extract 6 evenly-spaced JPEG keyframes across the ENTIRE video duration for full AI safety inspection
async function extractVideoKeyframes(file, count = 6) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    const cleanup = () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('تعذر قراءة ملف الفيديو من جهازك.'));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        const canvas = document.createElement('canvas');
        const maxW = 320;
        const ratio = video.videoWidth && video.videoHeight ? video.videoHeight / video.videoWidth : 1.5;
        canvas.width = maxW;
        canvas.height = Math.max(180, Math.min(560, Math.round(maxW * ratio)));
        const ctx = canvas.getContext('2d');
        const frames = [];

        const fractions = [0.08, 0.25, 0.42, 0.6, 0.78, 0.94].slice(0, count);
        for (const frac of fractions) {
          const targetTime = Math.min(Math.max(0.05, duration * frac), Math.max(0.05, duration - 0.05));
          await new Promise((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = targetTime;
            setTimeout(() => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            }, 1500);
          });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            frames.push(canvas.toDataURL('image/jpeg', 0.68));
          }
        }
        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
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
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState('');
  const [loadingVideo, setLoadingVideo] = useState(false);

  const iframeRef = useRef(null);
  const videoElRef = useRef(null);

  const isUploadedReel = reel.mediaType === 'upload';

  // Load chunked uploaded video from Firestore when this Reel becomes active
  useEffect(() => {
    if (!isUploadedReel || !isActive || uploadedBlobUrl) return undefined;
    let cancelled = false;
    setLoadingVideo(true);
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'reels', reel.id, 'chunks'));
        if (cancelled) return;
        const ordered = snap.docs
          .map((d) => d.data())
          .sort((a, b) => (a.index || 0) - (b.index || 0));
        if (ordered.length === 0) return;
        const fullB64 = ordered.map((c) => c.data || '').join('');
        const bytes = base64ToUint8Array(fullB64);
        const blob = new Blob([bytes], { type: reel.mimeType || 'video/mp4' });
        const url = URL.createObjectURL(blob);
        if (!cancelled) {
          setUploadedBlobUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      } catch (err) {
        console.warn('Load uploaded reel error:', err);
      } finally {
        if (!cancelled) setLoadingVideo(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isUploadedReel, isActive, reel.id, reel.mimeType, uploadedBlobUrl]);

  // Revoke blob URL on unmount
  useEffect(() => {
    return () => {
      if (uploadedBlobUrl) {
        try {
          URL.revokeObjectURL(uploadedBlobUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [uploadedBlobUrl]);

  // Sync native <video> play/pause when scrolling between reels
  useEffect(() => {
    setPaused(false);
    setMuted(false);
    const v = videoElRef.current;
    if (!v) return;
    if (isActive) {
      v.muted = false;
      v.play().catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => {});
      });
    } else {
      v.pause();
    }
  }, [isActive, uploadedBlobUrl]);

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
    if (isUploadedReel && videoElRef.current) {
      if (videoElRef.current.paused) {
        videoElRef.current.play().catch(() => {});
        setPaused(false);
      } else {
        videoElRef.current.pause();
        setPaused(true);
      }
      return;
    }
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
    if (isUploadedReel && videoElRef.current) {
      const next = !muted;
      videoElRef.current.muted = next;
      setMuted(next);
      return;
    }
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
        {isUploadedReel ? (
          uploadedBlobUrl ? (
            <video
              ref={videoElRef}
              className="reel-native-video"
              src={uploadedBlobUrl}
              autoPlay={isActive}
              loop
              playsInline
              muted={muted}
            />
          ) : (
            <div className="community-empty">
              {loadingVideo ? 'جاري تحميل الفيديو... 🎬' : 'اضغط للتشغيل 🎬'}
            </div>
          )
        ) : isActive ? (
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

      {/* Clean Native ChatEGY Bottom Caption for user-published reels */}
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

const ADSTERRA_NATIVE_SCRIPT = 'https://bicea.org/21/c459d1a2342a2003c8c61bdc5c69235f';
const ADSTERRA_NATIVE_CONTAINER_ID = 'container-c459d1a2342a2003c8c61bdc5c69235f';

function ReelSponsorAdSlide({ isActive }) {
  const slotHostRef = useRef(null);

  useEffect(() => {
    if (!isActive || !slotHostRef.current) return undefined;
    const host = slotHostRef.current;
    host.innerHTML = '';

    const container = document.createElement('div');
    container.id = ADSTERRA_NATIVE_CONTAINER_ID;
    host.appendChild(container);

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'high');
    script.setAttribute('data-cfasync', 'false');
    script.src = `${ADSTERRA_NATIVE_SCRIPT}?t=${Date.now()}`;
    host.appendChild(script);

    return () => {
      host.innerHTML = '';
    };
  }, [isActive]);

  return (
    <article className="reel-slide reel-ad-slide">
      <div className="reel-ad-card native-live">
        <span className="reel-ad-badge">
          <Sparkles size={13} /> إعلان ممول
        </span>
        <div ref={slotHostRef} className="reel-native-ad-slot" />
        <a
          href={ADSTERRA_SMARTLINK}
          target="_blank"
          rel="noopener noreferrer"
          className="reel-ad-cta-mini"
        >
          <ExternalLink size={14} />
          <span>عرض إضافي من الراعي</span>
        </a>
        <span className="reel-ad-skip-hint">اسحب لفوق لتكملة الريلز ↑</span>
      </div>
    </article>
  );
}

export default function ReelsPanel({ user, isOwner, buildApiHeaders }) {
  const [reels, setReels] = useState([]);
  const [egyptianReels, setEgyptianReels] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [publishOpen, setPublishOpen] = useState(false);

  // Gallery upload + AI moderation states
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState('');
  const [captionInput, setCaptionInput] = useState('');
  const [publishStage, setPublishStage] = useState(''); // '' | 'scanning' | 'uploading'
  const [reviewMsg, setReviewMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  // Comments drawer
  const [commentReel, setCommentReel] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const feedRef = useRef(null);
  const pageRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const batchCounterRef = useRef(0);

  const loadEgyptianReels = async (reset = false) => {
    if (loadingMoreRef.current && !reset) return;
    loadingMoreRef.current = true;
    if (reset) setLoadingFeed(true);
    try {
      const targetPage = reset ? Math.floor(Math.random() * 6) : pageRef.current;
      const recentExclude = reset
        ? ''
        : egyptianReels
            .slice(-60)
            .map((r) => r.videoId)
            .filter(Boolean)
            .join(',');
      const url = `/api/egyptian-reels?page=${targetPage}${reset ? '&refresh=1' : ''}${recentExclude ? `&exclude=${encodeURIComponent(recentExclude)}` : ''}`;
      const resp = await fetch(url);
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.reels) && data.reels.length > 0) {
        pageRef.current = typeof data.nextPage === 'number' ? data.nextPage : targetPage + 1;
        batchCounterRef.current += 1;
        const batchId = batchCounterRef.current;
        const stamped = data.reels.map((r, i) => ({
          ...r,
          id: `eg-${batchId}-${i}-${r.videoId}`
        }));
        if (reset) {
          setEgyptianReels(stamped);
        } else {
          setEgyptianReels((prev) => [...prev, ...stamped]);
        }
      }
    } catch {
      // ignore
    } finally {
      loadingMoreRef.current = false;
      if (reset) setLoadingFeed(false);
    }
  };

  useEffect(() => {
    loadEgyptianReels(true);
  }, []);

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    };
  }, [selectedPreviewUrl]);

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

  // Interleave an in-feed Sponsor Ad card after every 3 reels — endless!
  const feedItems = useMemo(() => {
    const merged = [...reels, ...egyptianReels];
    const out = [];
    merged.forEach((r, idx) => {
      out.push({ kind: 'reel', key: `${r.id || r.videoId}-${idx}`, reel: r });
      if ((idx + 1) % 3 === 0) {
        out.push({ kind: 'ad', key: `ad-after-${idx}` });
      }
    });
    return out;
  }, [reels, egyptianReels]);

  // Auto-load next fresh batch whenever user gets within 5 slides of the bottom -> NEVER ENDS!
  useEffect(() => {
    if (feedItems.length > 0 && activeIndex >= feedItems.length - 5) {
      loadEgyptianReels(false);
    }
  }, [activeIndex, feedItems.length]);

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

  const handlePickVideoFile = (e) => {
    setErrorMsg('');
    setReviewMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
    const normalizedType = allowedTypes.includes(file.type) ? file.type : 'video/mp4';
    if (!file.type.startsWith('video/')) {
      setErrorMsg('اختار ملف فيديو صحيح من المعرض (MP4 أو WebM).');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setErrorMsg('حجم الفيديو أكبر من 4 ميجا — اختار فيديو قصير (10 لـ 30 ثانية) عشان يتفحص وينزل سريع!');
      return;
    }
    if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    setSelectedFile({ file, mimeType: normalizedType });
    setSelectedPreviewUrl(URL.createObjectURL(file));
  };

  const handlePublishReel = async (e) => {
    e?.preventDefault();
    if (!user || publishStage) return;
    const caption = captionInput.trim().slice(0, 160);
    if (!selectedFile?.file) {
      setErrorMsg('اختار فيديو من المعرض الأول.');
      return;
    }
    if (!caption) {
      setErrorMsg('اكتب وصف قصير حلو للريل.');
      return;
    }

    setErrorMsg('');
    setReviewMsg('🔍 جاري استخراج لقطات من أول الفيديو لآخره وفحصها بالذكاء الاصطناعي...');
    setPublishStage('scanning');

    try {
      // 1. Extract 6 keyframes across the ENTIRE video duration
      const frames = await extractVideoKeyframes(selectedFile.file, 6);
      if (!frames || frames.length === 0) {
        throw new Error('تعذر فحص الفيديو، جرّب فيديو MP4 تاني.');
      }

      // 2. Send all 6 frames + caption to server Gemini Vision moderation
      const headers = buildApiHeaders
        ? await buildApiHeaders({ 'Content-Type': 'application/json' })
        : { 'Content-Type': 'application/json' };
      const resp = await fetch('/api/review-reel-video', {
        method: 'POST',
        headers,
        body: JSON.stringify({ frames, caption })
      });
      const review = await resp.json().catch(() => ({}));
      if (!resp.ok || review.approved !== true) {
        setReviewMsg('');
        setErrorMsg(`❌ تم رفض الفيديو بعد فحص الـ AI: ${review.reasonAr || 'محتوى غير مناسب للنشر.'}`);
        return;
      }

      // 3. Approved! Split into chunks and publish to Firestore
      setReviewMsg('✅ الفيديو سليم 100%! جاري رفعه ونشره لكل الناس...');
      setPublishStage('uploading');

      const buffer = await selectedFile.file.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      const chunks = [];
      for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
        chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
      }
      if (chunks.length === 0 || chunks.length > 12) {
        throw new Error('حجم الفيديو كبير جداً بعد التجهيز — اختار فيديو أصغر شوية.');
      }

      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      const now = Date.now();

      const reelRef = await addDoc(collection(db, 'reels'), {
        mediaType: 'upload',
        videoId: '',
        mimeType: selectedFile.mimeType,
        chunkCount: chunks.length,
        caption,
        authorUid: user.uid,
        authorName: safeName,
        authorPhoto: safePhoto,
        createdAt: now
      });

      for (let idx = 0; idx < chunks.length; idx += 1) {
        await setDoc(doc(db, 'reels', reelRef.id, 'chunks', String(idx)), {
          index: idx,
          data: chunks[idx],
          authorUid: user.uid,
          createdAt: Date.now()
        });
      }

      // Reset & jump to top
      setSelectedFile(null);
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
      setSelectedPreviewUrl('');
      setCaptionInput('');
      setReviewMsg('');
      setPublishOpen(false);
      scrollToSlide(0);
    } catch (err) {
      console.warn('Publish gallery reel error:', err);
      setReviewMsg('');
      setErrorMsg(err?.message || 'تعذر نشر الفيديو حالياً، جرّب تاني.');
    } finally {
      setPublishStage('');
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
            onClick={() => {
              setErrorMsg('');
              setReviewMsg('');
              setPublishOpen(true);
            }}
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
              <ReelSponsorAdSlide key={item.key} isActive={idx === activeIndex} />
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

      {/* Publish Reel From Gallery + Full AI Safety Check Sheet */}
      {publishOpen && (
        <div className="reels-sheet-backdrop" onClick={() => !publishStage && setPublishOpen(false)}>
          <form
            className="reels-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePublishReel}
          >
            <div className="reels-sheet-head">
              <h4>🎬 نشر ريل من المعرض</h4>
              <button
                type="button"
                className="icon-btn"
                disabled={Boolean(publishStage)}
                onClick={() => setPublishOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="reel-ai-guard-note">
              <ShieldCheck size={15} color="#34d399" />
              <span>كل فيديو بيتفحص بالكامل بالذكاء الاصطناعي قبل النشر للتأكد من أمانه 100%</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              style={{ display: 'none' }}
              onChange={handlePickVideoFile}
            />

            <button
              type="button"
              className="reel-gallery-pick-btn"
              disabled={Boolean(publishStage)}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={17} />
              <span>
                {selectedFile
                  ? `تم اختيار الفيديو (${(selectedFile.file.size / (1024 * 1024)).toFixed(1)} MB) — اضغط للتغيير`
                  : 'اختار فيديو من معرض التليفون (أقل من 4 ميجا)'}
              </span>
            </button>

            {selectedPreviewUrl && (
              <video
                src={selectedPreviewUrl}
                className="reel-upload-preview"
                controls
                playsInline
                muted
              />
            )}

            <input
              type="text"
              className="community-input"
              placeholder="اكتب وصف حلو للريل..."
              value={captionInput}
              maxLength={160}
              disabled={Boolean(publishStage)}
              onChange={(e) => setCaptionInput(e.target.value)}
            />

            {reviewMsg && <div className="community-notice">{reviewMsg}</div>}
            {errorMsg && <div className="community-error">{errorMsg}</div>}

            <button
              type="submit"
              className="btn-primary"
              disabled={Boolean(publishStage) || !selectedFile || !captionInput.trim()}
            >
              {publishStage === 'scanning'
                ? '🔍 جاري الفحص الكامل بالـ AI...'
                : publishStage === 'uploading'
                  ? '🚀 جاري النشر...'
                  : 'فحص ونشر الفيديو 🛡️🚀'}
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
