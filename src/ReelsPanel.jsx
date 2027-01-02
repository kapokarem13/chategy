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
  ArrowLeft,
  ArrowRight,
  Bot,
  Crown,
  Download,
  Heart,
  Home,
  LayoutGrid,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
  WifiOff,
  X
} from 'lucide-react';
import { db } from './firebase';
import { deleteOfflineReel, getAllOfflineReels, saveOfflineReel } from './offlineReelsDb';
import ProfileModal from './ProfileModal.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import AdBannerSlot from './AdBannerSlot.jsx';

const MAX_VIDEO_BYTES = 4 * 1024 * 1024; // 4 MB
const CHUNK_CHAR_SIZE = 500000;
const SEEN_STORAGE_KEY = 'chategy_seen_reels_v1';
const CAT_CACHE_STORAGE_KEY = 'chategy_reels_cat_cache_v1';

function readCachedCategoryReels(catId) {
  try {
    const raw = localStorage.getItem(`${CAT_CACHE_STORAGE_KEY}_${catId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((r) => r?.videoId).slice(0, 18) : [];
  } catch {
    return [];
  }
}

function writeCachedCategoryReels(catId, list) {
  if (!catId || catId === 'offline' || catId === 'search' || !Array.isArray(list) || list.length === 0) return;
  try {
    localStorage.setItem(`${CAT_CACHE_STORAGE_KEY}_${catId}`, JSON.stringify(list.slice(0, 18)));
  } catch {
    // ignore storage quota errors
  }
}

export const OFFLINE_DOWNLOAD_CATEGORIES = [
  { id: 'all', label: '🔥 الكل' },
  { id: 'comedy', label: '😂 كوميدي' },
  { id: 'football', label: '⚽ كورة' },
  { id: 'gaming', label: '🎮 جيمنج' },
  { id: 'anime', label: '⛩️ أنمي' },
  { id: 'movies', label: '🎬 أفلام' },
  { id: 'action', label: '💥 أكشن' },
  { id: 'cars', label: '🏎️ عربيات' },
  { id: 'music', label: '🎵 أغاني' }
];

export const REEL_CATEGORIES = [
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
  { id: 'comedy', label: '😂 كوميدي' },
  { id: 'offline', label: '📴 بدون نت' }
];

function getReelInteractionKey(reel) {
  if (!reel) return '';
  if (reel.videoId && /^[A-Za-z0-9_-]{11}$/.test(reel.videoId)) {
    return `yt_${reel.videoId}`;
  }
  const cleanId = String(reel.sourceReelId || reel.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  return cleanId.length >= 4 ? `up_${cleanId}` : '';
}

function loadSeenVideoIds() {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((s) => typeof s === 'string').slice(-4000) : [];
  } catch {
    return [];
  }
}

function persistSeenVideoIds(list) {
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(list.slice(-4000)));
  } catch {
    // ignore storage quota errors
  }
}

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
  isPreload,
  user,
  isOwner,
  clearScreen = false,
  onToggleClearScreen,
  onOpenComments,
  onDeleteReel,
  onSaveOffline,
  onRemoveOffline,
  onVideoEnded,
  onAskAi
}) {
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [commentsCount, setCommentsCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fastForward2x, setFastForward2x] = useState(false);
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState('');
  const [uploadedBlob, setUploadedBlob] = useState(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [savedOfflineNotice, setSavedOfflineNotice] = useState(false);

  const iframeRef = useRef(null);
  const videoElRef = useRef(null);
  const speedHoldTimerRef = useRef(null);
  const didHold2xRef = useRef(false);

  const applyPlaybackRate = (rate) => {
    if (videoElRef.current) {
      try {
        videoElRef.current.playbackRate = rate;
      } catch {
        // ignore
      }
    }
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [rate] }),
        '*'
      );
    } catch {
      // ignore
    }
  };

  const startSideHold2x = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    if (xRatio > 0.3 && xRatio < 0.7) return; // Only left/right side edges trigger 2x speed!
    clearTimeout(speedHoldTimerRef.current);
    speedHoldTimerRef.current = setTimeout(() => {
      didHold2xRef.current = true;
      setFastForward2x(true);
      applyPlaybackRate(2);
    }, 180);
  };

  const endSideHold2x = () => {
    clearTimeout(speedHoldTimerRef.current);
    if (fastForward2x) {
      setFastForward2x(false);
      applyPlaybackRate(1);
    }
  };

  useEffect(() => {
    return () => {
      clearTimeout(speedHoldTimerRef.current);
    };
  }, []);

  const isUploadedReel = reel.mediaType === 'upload';
  const isOfflineReel = reel.mediaType === 'offline';
  const interactionKey = getReelInteractionKey(reel);

  // Create local object URL for IndexedDB offline video
  useEffect(() => {
    if (!isOfflineReel || !reel.blob) return undefined;
    const url = URL.createObjectURL(reel.blob);
    setUploadedBlobUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    };
  }, [isOfflineReel, reel.blob]);

  // Preload chunked uploaded video from Firestore when active OR next slide (TikTok-style instant playback!)
  useEffect(() => {
    if (!isUploadedReel || (!isActive && !isPreload) || uploadedBlobUrl) return undefined;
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
          setUploadedBlob(blob);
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
  }, [isUploadedReel, isActive, isPreload, reel.id, reel.mimeType, uploadedBlobUrl]);

  // Revoke uploaded blob URL on unmount
  useEffect(() => {
    return () => {
      if (isUploadedReel && uploadedBlobUrl) {
        try {
          URL.revokeObjectURL(uploadedBlobUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [isUploadedReel, uploadedBlobUrl]);

  const postPlayerCmd = (func, args = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // ignore
    }
  };

  const prebufferTimerRef = useRef(null);

  // Sync playback instantly when sliding onto a preloaded Reel (TikTok-style!)
  useEffect(() => {
    clearTimeout(prebufferTimerRef.current);
    setPaused(false);
    setMuted(false);

    if (isUploadedReel || isOfflineReel) {
      const v = videoElRef.current;
      if (!v) return undefined;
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
      return undefined;
    }

    // For preloaded YouTube Shorts iframes: play immediately on active, pre-buffer silently on preload!
    if (isActive) {
      postPlayerCmd('setPlaybackQuality', ['small']);
      postPlayerCmd('playVideo');
      postPlayerCmd('unMute');
      const t1 = setTimeout(() => {
        postPlayerCmd('playVideo');
        postPlayerCmd('unMute');
      }, 300);
      const t2 = setTimeout(() => postPlayerCmd('playVideo'), 850);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else if (isPreload) {
      postPlayerCmd('mute');
      postPlayerCmd('pauseVideo');
    }
    return undefined;
  }, [isActive, isPreload, isUploadedReel, isOfflineReel, uploadedBlobUrl]);

  useEffect(() => {
    return () => clearTimeout(prebufferTimerRef.current);
  }, []);

  const togglePlayPause = () => {
    if ((isUploadedReel || isOfflineReel) && videoElRef.current) {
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
    if ((isUploadedReel || isOfflineReel) && videoElRef.current) {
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

  // Native ChatEGY Likes & Comments on EVERY SINGLE REEL (both scraped & uploaded!)
  useEffect(() => {
    if (!user || !interactionKey || (!isActive && !isPreload)) return undefined;
    const unsubLikes = onSnapshot(
      collection(db, 'reelInteractions', interactionKey, 'likes'),
      (snap) => {
        setLikesCount(snap.size);
        setLikedByMe(snap.docs.some((d) => d.id === user.uid));
      },
      () => {}
    );
    const unsubComments = onSnapshot(
      collection(db, 'reelInteractions', interactionKey, 'comments'),
      (snap) => {
        setCommentsCount(snap.size);
      },
      () => {}
    );
    return () => {
      unsubLikes();
      unsubComments();
    };
  }, [user, interactionKey, isActive, isPreload]);

  const toggleLike = async (e) => {
    e.stopPropagation();
    if (!user || !interactionKey) return;
    const likeRef = doc(db, 'reelInteractions', interactionKey, 'likes', user.uid);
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

  const handleSaveOfflineClick = async (e) => {
    e.stopPropagation();
    if (!uploadedBlob || !onSaveOffline) return;
    const ok = await onSaveOffline(reel, uploadedBlob);
    if (ok) {
      setSavedOfflineNotice(true);
      setTimeout(() => setSavedOfflineNotice(false), 2200);
    }
  };

  const canDelete = isUploadedReel && (isOwner || reel.authorUid === user?.uid);
  // Always mount active + next preloaded reel (even on mobile!) so the next reel pre-buffers in memory before swiping!
  const shouldMountIframe = !isUploadedReel && !isOfflineReel && (isActive || isPreload);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const endedFiredRef = useRef(false);

  useEffect(() => {
    setIframeLoaded(false);
  }, [reel.videoId, shouldMountIframe]);

  useEffect(() => {
    endedFiredRef.current = false;
    if (!isActive || isUploadedReel || isOfflineReel) return undefined;
    const onMessage = (ev) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) return;
      try {
        const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        const ended =
          (data?.event === 'onStateChange' && data?.info === 0) ||
          (data?.event === 'infoDelivery' && data?.info?.playerState === 0);
        if (ended && !endedFiredRef.current) {
          endedFiredRef.current = true;
          onVideoEnded?.();
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isActive, isUploadedReel, isOfflineReel, onVideoEnded]);

  return (
    <article className="reel-slide">
      <div className="reel-media-wrap">
        {isUploadedReel || isOfflineReel ? (
          uploadedBlobUrl ? (
            <video
              ref={videoElRef}
              className="reel-native-video"
              src={uploadedBlobUrl}
              preload="auto"
              autoPlay={isActive}
              playsInline
              muted={muted}
              onEnded={() => {
                if (isActive && !endedFiredRef.current) {
                  endedFiredRef.current = true;
                  onVideoEnded?.();
                }
              }}
            />
          ) : (
            <div className="reel-silent-stage" aria-hidden="true" />
          )
        ) : shouldMountIframe ? (
          <>
            {!iframeLoaded && (
              <img
                className="reel-thumb"
                src={`https://i.ytimg.com/vi/${reel.videoId}/mqdefault.jpg`}
                alt=""
                decoding="async"
                fetchPriority="high"
                style={{ position: 'absolute', inset: 0, zIndex: 1 }}
              />
            )}
            <iframe
              ref={iframeRef}
              className="reel-iframe"
              src={`https://www.youtube.com/embed/${reel.videoId}?autoplay=1&mute=1&vq=small&controls=0&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&rel=0&playsinline=1&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin : 'https://chategy.vercel.app')}`}
              title="ChatEGY Reel"
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => {
                setIframeLoaded(true);
                try {
                  iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*');
                } catch {
                  // ignore
                }
                postPlayerCmd('setPlaybackQuality', ['small']);
                if (isActive) {
                  postPlayerCmd('playVideo');
                  if (!muted) postPlayerCmd('unMute');
                } else {
                  // Silently buffer the start of the NEXT reel in RAM so it plays immediately even if internet drops!
                  postPlayerCmd('mute');
                  postPlayerCmd('playVideo');
                  clearTimeout(prebufferTimerRef.current);
                  prebufferTimerRef.current = setTimeout(() => {
                    postPlayerCmd('pauseVideo');
                    postPlayerCmd('seekTo', [0, true]);
                  }, 1600);
                }
              }}
            />
          </>
        ) : (
          <img
            className="reel-thumb"
            src={`https://i.ytimg.com/vi/${reel.videoId}/mqdefault.jpg`}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}

        {/* Native tap shield: center tap play/pause + hold left/right side for 2x speed like TikTok! */}
        <div
          className="reel-tap-shield"
          role="button"
          tabIndex={0}
          aria-label={paused ? 'تشغيل' : 'إيقاف مؤقت'}
          onPointerDown={startSideHold2x}
          onPointerUp={endSideHold2x}
          onPointerCancel={endSideHold2x}
          onPointerLeave={endSideHold2x}
          onClick={() => {
            if (didHold2xRef.current) {
              didHold2xRef.current = false;
              return;
            }
            togglePlayPause();
          }}
          onKeyDown={(e) => e.key === ' ' && togglePlayPause()}
        >
          {fastForward2x && (
            <div className="reel-speed-2x-badge">⚡ 2x السرعة</div>
          )}
          {paused && !fastForward2x && (
            <div className="reel-paused-indicator">
              <Play size={34} fill="#fff" />
            </div>
          )}
        </div>
      </div>

      {/* Top-Left Creator Header Badge inside Video Frame (hidden in الشاشة الخيالية) */}
      {!clearScreen && (
        <div className="reel-neon-creator-bar">
          <div className="reel-creator-ring">
            {reel.authorPhoto ? (
              <img src={reel.authorPhoto} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span>{String(reel.authorName || 'C').slice(0, 1)}</span>
            )}
          </div>
          <div className="reel-creator-meta">
            <strong>
              {reel.authorName || 'ChatEGY'} <span className="reel-gold-check">✓</span>
            </strong>
            <span>🎵 Original Audio • ChatEGY</span>
          </div>
        </div>
      )}

      {/* Clean Native ChatEGY Bottom Caption + Neon Hashtags */}
      {!clearScreen && (
        <div className="reel-overlay-bottom cyber-reel-bottom">
          {reel.caption && <p className="reel-caption">{reel.caption}</p>}
          <div className="reel-neon-hashtags">#ChatEGY #مصر #ريلز #ترند</div>
        </div>
      )}

      {/* Native ChatEGY Side Actions (hidden completely in الشاشة الخيالية mode!) */}
      {!clearScreen && (
      <div className="reel-side-actions">
        <button
          type="button"
          className="reel-action-btn"
          onClick={toggleMute}
          title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {muted ? <VolumeX size={21} /> : <Volume2 size={21} />}
        </button>

        {interactionKey && (
          <>
            <button
              type="button"
              className={`reel-action-btn ${likedByMe ? 'liked' : ''}`}
              onClick={toggleLike}
              title="لايك ChatEGY"
            >
              <Heart size={22} fill={likedByMe ? '#fb7185' : 'none'} />
              <span>{likesCount}</span>
            </button>
            <button
              type="button"
              className="reel-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenComments({ ...reel, interactionKey });
              }}
              title="تعليقات ChatEGY"
            >
              <MessageCircle size={22} />
              <span>{commentsCount}</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="reel-action-btn ai-reel-btn"
          onClick={(e) => {
            e.stopPropagation();
            let frameBase64 = '';
            const v = videoElRef.current;
            if (v && v.videoWidth && v.videoHeight) {
              try {
                const c = document.createElement('canvas');
                const scale = Math.min(1, 480 / v.videoWidth);
                c.width = Math.round(v.videoWidth * scale);
                c.height = Math.round(v.videoHeight * scale);
                const ctx = c.getContext('2d');
                if (ctx) {
                  ctx.drawImage(v, 0, 0, c.width, c.height);
                  frameBase64 = c.toDataURL('image/jpeg', 0.72);
                }
              } catch {
                // ignore
              }
            }
            onAskAi?.(reel, frameBase64);
          }}
          title="اسأل شات إيجي AI عن الفيديو ده"
        >
          <Bot size={21} />
          <span>اسأل AI</span>
        </button>

        <button
          type="button"
          className="reel-action-btn"
          onClick={(e) => {
            e.stopPropagation();
            onToggleClearScreen?.();
          }}
          title="الشاشة الخيالية — إخفاء كل الأزرار"
        >
          <Sparkles size={20} />
          <span>خيالية</span>
        </button>

        {isUploadedReel && uploadedBlob && (
          <button
            type="button"
            className={`reel-action-btn ${savedOfflineNotice ? 'liked' : ''}`}
            onClick={handleSaveOfflineClick}
            title="حفظ للمشاهدة بدون نت 📴"
          >
            <Download size={19} />
            <span>{savedOfflineNotice ? 'اتحفظ ✓' : 'بدون نت'}</span>
          </button>
        )}

        {isOfflineReel && onRemoveOffline && (
          <button
            type="button"
            className="reel-action-btn danger"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveOffline(reel.id);
            }}
            title="إزالة من المحفوظات"
          >
            <Trash2 size={18} />
          </button>
        )}

        {canDelete && (
          <button
            type="button"
            className="reel-action-btn danger"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteReel(reel.id);
            }}
            title="حذف الريل"
          >
            <Trash2 size={19} />
          </button>
        )}
      </div>
      )}
    </article>
  );
}

function ReelSponsorAdSlide({ isActive, slideKey }) {
  return (
    <article className="reel-slide reel-ad-slide-full">
      {isActive ? (
        <iframe
          key={slideKey}
          className="reel-ad-iframe"
          src={`/ad-slot.html?s=${encodeURIComponent(slideKey)}`}
          title="Sponsor"
          scrolling="auto"
        />
      ) : (
        <div className="reel-ad-iframe" />
      )}
    </article>
  );
}

export default function ReelsPanel({ user, isOwner, buildApiHeaders, onBack }) {
  const [showCategoryHub, setShowCategoryHub] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [reels, setReels] = useState([]);
  const [categoryReels, setCategoryReels] = useState([]);
  const [offlineReels, setOfflineReels] = useState([]);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [publishOpen, setPublishOpen] = useState(false);
  const [myProfile, setMyProfile] = useState(null);
  const [activeStories, setActiveStories] = useState([]);
  const [viewingProfile, setViewingProfile] = useState(null); // { uid, name, photo }

  useEffect(() => {
    if (!user) {
      setMyProfile(null);
      setActiveStories([]);
      return undefined;
    }
    const unsubMe = onSnapshot(
      doc(db, 'userProfiles', user.uid),
      (snap) => setMyProfile(snap.exists() ? snap.data() : null),
      () => {}
    );
    const unsubStories = onSnapshot(
      query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => {
        const now = Date.now();
        const seenAuthors = new Set();
        const uniqueActive = [];
        for (const d of snap.docs) {
          const st = { id: d.id, ...d.data() };
          if ((st.expiresAt || 0) <= now) continue;
          if (seenAuthors.has(st.authorUid)) continue;
          seenAuthors.add(st.authorUid);
          uniqueActive.push(st);
        }
        setActiveStories(uniqueActive);
      },
      () => {}
    );
    return () => {
      unsubMe();
      unsubStories();
    };
  }, [user]);

  // Gallery upload + AI moderation states
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState('');
  const [captionInput, setCaptionInput] = useState('');
  const [publishStage, setPublishStage] = useState(''); // '' | 'scanning' | 'uploading'
  const [reviewMsg, setReviewMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  // Native ChatEGY Comments drawer (works for EVERY Reel!)
  const [commentReel, setCommentReel] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Ask ChatEGY AI about the active Reel on screen!
  const [aiReel, setAiReel] = useState(null);
  const [aiFrame, setAiFrame] = useState('');
  const [aiMsgs, setAiMsgs] = useState([]);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const handleAskReelAi = async (questionText) => {
    const cleanQ = String(questionText ?? aiQuestion).trim().slice(0, 600);
    if (!cleanQ || !aiReel || aiBusy) return;
    setAiBusy(true);
    setAiQuestion('');
    setAiMsgs((prev) => [...prev, { role: 'user', text: cleanQ }]);
    try {
      const headers = buildApiHeaders
        ? await buildApiHeaders(true)
        : { 'Content-Type': 'application/json' };
      const r = await fetch('/api/reel-ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: cleanQ,
          videoId: aiReel.videoId || '',
          caption: aiReel.caption || '',
          category: aiReel.category || selectedCategory,
          frameBase64: aiFrame || ''
        })
      });
      const data = await r.json().catch(() => ({}));
      setAiMsgs((prev) => [
        ...prev,
        {
          role: 'ai',
          text: data?.reply || data?.error || 'تعذر تحليل الفيديو دلوقتي، جرب تسأل تاني!'
        }
      ]);
    } catch {
      setAiMsgs((prev) => [...prev, { role: 'ai', text: 'حصل تقطع في الشبكة — جرب تاني!' }]);
    } finally {
      setAiBusy(false);
    }
  };

  const feedRef = useRef(null);
  const pageRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const batchCounterRef = useRef(0);
  const seenListRef = useRef(loadSeenVideoIds());
  const seenSetRef = useRef(new Set(seenListRef.current));

  const markVideoSeen = (videoId) => {
    if (!videoId || seenSetRef.current.has(videoId)) return;
    seenSetRef.current.add(videoId);
    seenListRef.current.push(videoId);
    if (seenListRef.current.length > 4000) {
      const removed = seenListRef.current.shift();
      if (removed) seenSetRef.current.delete(removed);
    }
    persistSeenVideoIds(seenListRef.current);
  };

  const refreshOfflineList = async () => {
    const list = await getAllOfflineReels();
    setOfflineReels(
      list.map((item) => ({
        ...item,
        mediaType: 'offline',
        sourceReelId: item.id
      }))
    );
  };

  const [offlineStatusMsg, setOfflineStatusMsg] = useState('');
  const [offlineDownloadCategory, setOfflineDownloadCategory] = useState('all');
  const [clearScreen, setClearScreen] = useState(false);

  const stopOfflineSyncRef = useRef(false);

  const stopOfflineDownload = () => {
    stopOfflineSyncRef.current = true;
    setOfflineStatusMsg('⏹️ تم إيقاف التحميل — كل الفيديوهات اللي نزلت محفوظة وشغالة بدون نت!');
  };

  // Download fresh videos for the user's chosen category (NO Islamic category in offline downloads!)
  const syncFreshOfflinePack = async (
    communityList = reels,
    manual = false,
    targetCount = 20,
    chosenCategory = offlineDownloadCategory
  ) => {
    if (syncingOffline) return;
    if (!navigator.onLine) {
      if (manual) {
        setOfflineStatusMsg('مفيش إنترنت حالياً — افتح النت لحظة عشان ننزّلك فيديوهات جديدة 📶');
      }
      return;
    }

    const safeCat =
      chosenCategory && chosenCategory !== 'islamic' && OFFLINE_DOWNLOAD_CATEGORIES.some((c) => c.id === chosenCategory)
        ? chosenCategory
        : 'all';
    const catLabel = OFFLINE_DOWNLOAD_CATEGORIES.find((c) => c.id === safeCat)?.label || 'الكل';

    stopOfflineSyncRef.current = false;
    setSyncingOffline(true);
    if (manual) {
      setOfflineStatusMsg(
        targetCount >= 100
          ? `🚀 جاري تحميل مكتبة ضخمة (${targetCount} فيديو — ${catLabel})...`
          : `⏳ جاري تحميل ${targetCount} فيديو جديد (${catLabel}) بدون نت...`
      );
    }
    let downloadedCount = 0;

    try {
      const existing = await getAllOfflineReels();
      const existingIds = new Set(existing.map((e) => e.id));

      // 1. Download user-uploaded community Reels only when downloading "all"
      if (safeCat === 'all') {
        const uploadedOnly = (Array.isArray(communityList) ? communityList : []).filter(
          (r) => r?.mediaType === 'upload' && !existingIds.has(r.id)
        );
        for (const r of uploadedOnly.slice(0, 6)) {
          if (stopOfflineSyncRef.current) break;
          try {
            if (manual) setOfflineStatusMsg(`⏳ جاري حفظ فيديو من المجتمع (${downloadedCount + 1})...`);
            const snap = await getDocs(collection(db, 'reels', r.id, 'chunks'));
            const ordered = snap.docs
              .map((d) => d.data())
              .sort((a, b) => (a.index || 0) - (b.index || 0));
            if (ordered.length === 0) continue;
            const fullB64 = ordered.map((c) => c.data || '').join('');
            const bytes = base64ToUint8Array(fullB64);
            const blob = new Blob([bytes], { type: r.mimeType || 'video/mp4' });
            const ok = await saveOfflineReel(r, blob);
            if (ok) {
              existingIds.add(r.id);
              downloadedCount += 1;
              await refreshOfflineList();
            }
          } catch {
            // continue next video
          }
        }
      }

      // 2. Continuously download fresh batches strictly for safeCat up to targetCount
      const maxRounds = Math.min(45, Math.ceil(targetCount / 14) + 2);
      let emptyRounds = 0;

      for (let round = 0; round < maxRounds && downloadedCount < targetCount; round += 1) {
        if (stopOfflineSyncRef.current) break;
        const excludeParam = Array.from(existingIds).slice(-60).join(',');
        const batchReqCount = Math.min(20, Math.max(8, targetCount - downloadedCount));
        const packResp = await fetch(
          `/api/offline-pack?count=${batchReqCount}&category=${encodeURIComponent(safeCat)}${
            excludeParam ? `&exclude=${encodeURIComponent(excludeParam)}` : ''
          }`
        );
        const packData = await packResp.json().catch(() => ({}));
        const packVideos = (Array.isArray(packData?.videos) ? packData.videos : []).filter(
          (v) => v?.id && !existingIds.has(v.id)
        );
        if (packVideos.length === 0) {
          emptyRounds += 1;
          if (emptyRounds >= 3) break;
          continue;
        }
        emptyRounds = 0;

        for (let i = 0; i < packVideos.length && downloadedCount < targetCount; i += 3) {
          if (stopOfflineSyncRef.current) break;
          const slice = packVideos.slice(i, i + 3);
          await Promise.allSettled(
            slice.map(async (item) => {
              if (stopOfflineSyncRef.current || !item?.downloadUrl) return;
              try {
                let vResp = await fetch(item.downloadUrl);
                if (!vResp.ok && item.directUrl) {
                  vResp = await fetch(item.directUrl);
                }
                if (!vResp.ok) return;
                const blob = await vResp.blob();
                if (!blob || blob.size < 10000) return;
                const ok = await saveOfflineReel(
                  {
                    id: item.id,
                    category: item.category || safeCat,
                    caption: item.caption,
                    authorName: item.authorName,
                    authorPhoto: '',
                    mimeType: blob.type || 'video/mp4'
                  },
                  blob
                );
                if (ok) {
                  existingIds.add(item.id);
                  downloadedCount += 1;
                  if (manual) {
                    setOfflineStatusMsg(
                      `⏳ تم تحميل ${downloadedCount} من ${targetCount} (${catLabel} • إجمالي المحفوظ: ${existingIds.size})...`
                    );
                  }
                }
              } catch {
                // continue next video
              }
            })
          );
          await refreshOfflineList();
        }
      }

      await refreshOfflineList();
      if (manual && !stopOfflineSyncRef.current) {
        setOfflineStatusMsg(
          downloadedCount > 0
            ? `✅ تم تحميل ${downloadedCount} فيديو جديد (${catLabel})! (إجمالي المحفوظ: ${existingIds.size} فيديو بدون نت)`
            : 'تعذر تحميل فيديوهات جديدة دلوقتي، جرب تاني بعد لحظة 🔄'
        );
      }
    } catch {
      if (manual) setOfflineStatusMsg('حصل خطأ في الشبكة — جرب تضغط تاني 🔄');
    } finally {
      setSyncingOffline(false);
    }
  };

  const [searchInput, setSearchInput] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [searchBarOpen, setSearchBarOpen] = useState(false);

  const loadCategoryReels = async (catId, reset = false, queryOverride = null, forceServerRefresh = false) => {
    const qText = (queryOverride !== null ? queryOverride : activeSearchQuery).trim();
    if (catId === 'offline' && !qText) {
      setLoadingFeed(false);
      await refreshOfflineList();
      return;
    }
    if (loadingMoreRef.current && !reset) return;
    loadingMoreRef.current = true;
    if (reset) {
      // Instant 0ms open from localStorage cache while fresh videos fetch silently!
      if (!qText && !forceServerRefresh) {
        const cached = readCachedCategoryReels(catId);
        if (cached.length > 0) {
          setCategoryReels(cached);
          setLoadingFeed(false);
        } else {
          setLoadingFeed(true);
        }
      } else {
        setLoadingFeed(true);
      }
    }
    try {
      const targetPage = reset ? (qText ? 0 : forceServerRefresh ? Math.floor(Math.random() * 5) : 0) : pageRef.current;
      // Pass recently seen IDs + currently loaded IDs so NEVER repeats a watched video!
      const loadedIds = reset ? [] : categoryReels.slice(-80).map((r) => r.videoId).filter(Boolean);
      const recentSeen = seenListRef.current.slice(-120);
      const excludeMerged = Array.from(new Set([...recentSeen, ...loadedIds])).slice(-180).join(',');

      const url = qText
        ? `/api/egyptian-reels?q=${encodeURIComponent(qText)}&page=${targetPage}${
            excludeMerged ? `&exclude=${encodeURIComponent(excludeMerged)}` : ''
          }`
        : `/api/egyptian-reels?category=${encodeURIComponent(catId)}&page=${targetPage}${
            forceServerRefresh ? '&refresh=1' : ''
          }${excludeMerged ? `&exclude=${encodeURIComponent(excludeMerged)}` : ''}`;

      const resp = await fetch(url);
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.reels) && data.reels.length > 0) {
        pageRef.current = typeof data.nextPage === 'number' ? data.nextPage : targetPage + 1;
        batchCounterRef.current += 1;
        const batchId = batchCounterRef.current;

        // Strictly filter out any already-seen videoId client-side too!
        const unseenOnly = data.reels.filter((r) => r?.videoId && !seenSetRef.current.has(r.videoId));
        const usable = unseenOnly.length > 0 ? unseenOnly : data.reels;

        const stamped = usable.map((r, i) => ({
          ...r,
          id: `${qText ? 'srch' : catId}-${batchId}-${i}-${r.videoId}`
        }));

        if (!qText) {
          writeCachedCategoryReels(catId, stamped);
        }

        if (reset) {
          setCategoryReels(stamped);
        } else {
          setCategoryReels((prev) => {
            const curIds = new Set(prev.map((x) => x.videoId));
            const uniqueNew = stamped.filter((x) => !curIds.has(x.videoId));
            return [...prev, ...uniqueNew];
          });
        }
      } else if (reset && qText) {
        setCategoryReels([]);
      }
    } catch {
      // ignore
    } finally {
      loadingMoreRef.current = false;
      if (reset) setLoadingFeed(false);
    }
  };

  const handleSubmitReelsSearch = (e) => {
    e?.preventDefault();
    const clean = searchInput.trim();
    if (!clean) return;
    setActiveSearchQuery(clean);
    setShowCategoryHub(false);
    setSearchBarOpen(false);
    pageRef.current = 0;
    setActiveIndex(0);
    if (feedRef.current) feedRef.current.scrollTo({ top: 0 });
    loadCategoryReels('search', true, clean);
  };

  useEffect(() => {
    refreshOfflineList();
  }, []);

  useEffect(() => {
    if (activeSearchQuery) return;
    pageRef.current = 0;
    setActiveIndex(0);
    if (feedRef.current) feedRef.current.scrollTo({ top: 0 });
    loadCategoryReels(selectedCategory, true, '', false);
  }, [selectedCategory, activeSearchQuery]);

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    };
  }, [selectedPreviewUrl]);

  // Subscribe to community uploaded reels (do NOT auto-download offline packs in background so 100% of bandwidth goes to instant Reels playback!)
  useEffect(() => {
    if (!user) return undefined;
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setReels(list);
      },
      (err) => console.warn('Reels snapshot error:', err)
    );
    return () => unsub();
  }, [user]);

  // Subscribe to ChatEGY-native comments for ANY Reel when comments drawer is open!
  useEffect(() => {
    const key = commentReel?.interactionKey || getReelInteractionKey(commentReel);
    if (!user || !key) {
      setComments([]);
      return undefined;
    }
    const q = query(
      collection(db, 'reelInteractions', key, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => unsub();
  }, [user, commentReel]);

  // Build feed strictly for the chosen category (interleave sponsor ad after 1st reel, then every 2 reels)
  const feedItems = useMemo(() => {
    if (selectedCategory === 'offline') {
      return offlineReels.map((r, idx) => ({
        kind: 'reel',
        key: `off-${r.id}-${idx}`,
        reel: r
      }));
    }
    const merged = selectedCategory === 'all' ? [...reels, ...categoryReels] : [...categoryReels];
    const hideAds = typeof window !== 'undefined' && Boolean(window.__chategyAdFree);
    const out = [];
    merged.forEach((r, idx) => {
      out.push({ kind: 'reel', key: `${r.id || r.videoId}-${idx}`, reel: r });
      if (!hideAds && idx % 2 === 0) {
        out.push({ kind: 'ad', key: `ad-${selectedCategory}-${idx}` });
      }
    });
    return out;
  }, [selectedCategory, reels, categoryReels, offlineReels]);

  // Find the next 2 actual Reel slides (skipping ad slides) so we always pre-buffer ahead!
  const preloadIndices = useMemo(() => {
    const set = new Set();
    let found = 0;
    for (let i = activeIndex + 1; i < feedItems.length && found < 2; i += 1) {
      if (feedItems[i]?.kind === 'reel') {
        set.add(i);
        found += 1;
      }
    }
    return set;
  }, [activeIndex, feedItems]);

  // Mark active video as seen after 1.2s so it NEVER repeats again!
  useEffect(() => {
    const current = feedItems[activeIndex];
    if (!current || current.kind !== 'reel' || !current.reel?.videoId) return undefined;
    const vid = current.reel.videoId;
    const timer = setTimeout(() => markVideoSeen(vid), 1200);
    return () => clearTimeout(timer);
  }, [activeIndex, feedItems]);

  // Auto-load next fresh batch whenever user gets within 5 slides of the bottom -> TRULY INFINITE!
  useEffect(() => {
    if (selectedCategory !== 'offline' && feedItems.length > 0 && activeIndex >= feedItems.length - 5) {
      loadCategoryReels(selectedCategory, false);
    }
  }, [activeIndex, feedItems.length, selectedCategory]);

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
      const frames = await extractVideoKeyframes(selectedFile.file, 6);
      if (!frames || frames.length === 0) {
        throw new Error('تعذر فحص الفيديو، جرّب فيديو MP4 تاني.');
      }

      const headers = buildApiHeaders
        ? await buildApiHeaders(true)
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

      setReviewMsg('✅ الفيديو سليم 100%! جاري رفعه ونشره لكل الناس وحفظه لـ بدون نت...');
      setPublishStage('uploading');

      const buffer = await selectedFile.file.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      const chunks = [];
      for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
        chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
      }
      if (chunks.length === 0 || chunks.length > 14) {
        throw new Error('حجم الفيديو كبير جداً بعد الترميز — اختار فيديو أصغر شوية.');
      }

      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      const now = Date.now();
      const reelRef = doc(collection(db, 'reels'));
      await setDoc(reelRef, {
        mediaType: 'upload',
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

      // Immediately cache locally in IndexedDB for "بدون نت" too!
      await saveOfflineReel(
        {
          id: reelRef.id,
          caption,
          authorName: safeName,
          authorPhoto: safePhoto,
          mimeType: selectedFile.mimeType
        },
        selectedFile.file
      );
      await refreshOfflineList();

      setSelectedFile(null);
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
      setSelectedPreviewUrl('');
      setCaptionInput('');
      setReviewMsg('');
      setPublishOpen(false);
      setSelectedCategory('all');
      scrollToSlide(0);
    } catch (err) {
      setReviewMsg('');
      setErrorMsg(err?.message || 'تعذر نشر الفيديو دلوقتي، جرب تاني.');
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
    const key = commentReel?.interactionKey || getReelInteractionKey(commentReel);
    if (!clean || !user || !key || sendingComment) return;
    setSendingComment(true);
    try {
      const safeName =
        String(myProfile?.displayName || user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safePhoto =
        typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL.slice(0, 512)
          : '';
      await addDoc(collection(db, 'reelInteractions', key, 'comments'), {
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

  const HUB_CAT_META = {
    islamic: {
      title: 'الدين الإسلامي',
      badge: '🕌',
      sub: 'قرآن كريم · الشعراوي · أدعية ومواعظ',
      art: '/reels-art/islamic.jpg',
      tone: 'tone-gold'
    },
    anime: {
      title: 'أنمي',
      badge: '⛩️',
      sub: 'فيديوهات مخصصة غير مكررة',
      art: '/reels-art/anime.jpg',
      tone: 'tone-pink'
    },
    ai: {
      title: 'ذكاء اصطناعي',
      badge: '',
      sub: 'فيديوهات مدهشة بأحدث تقنيات AI',
      art: '/reels-art/ai.jpg',
      tone: 'tone-cyan'
    },
    music: {
      title: 'أغاني',
      badge: '🎵',
      sub: 'فيديوهات موسيقية متنوعة',
      art: '/reels-art/music.jpg',
      tone: 'tone-magenta'
    },
    action: {
      title: 'أكشن',
      badge: '',
      sub: 'مشاهد أكشن وقتال ومغامرات',
      art: '/reels-art/action.jpg',
      tone: 'tone-fire'
    },
    tiktok: {
      title: 'تيك توك',
      badge: '',
      sub: 'أجمل مقاطع تيك توك والترندات',
      art: '/reels-art/tiktok.jpg',
      tone: 'tone-violet'
    },
    movies: {
      title: 'أفلام',
      badge: '',
      sub: 'مشاهد وأفلام ومقاطع سينمائية',
      art: '/reels-art/movies.jpg',
      tone: 'tone-blue'
    },
    cars: {
      title: 'عربيات',
      badge: '',
      sub: 'فيديوهات سيارات وأحدث الموديلات',
      art: '/reels-art/cars.jpg',
      tone: 'tone-red'
    },
    football: {
      title: 'كورة',
      badge: '',
      sub: 'أخبار ومقاطع كرة القدم',
      art: '/reels-art/football.jpg',
      tone: 'tone-sky'
    },
    gaming: {
      title: 'جيمنج',
      badge: '',
      sub: 'ألعاب وفيديوهات الألعاب',
      art: '/reels-art/gaming.svg',
      tone: 'tone-indigo'
    },
    comedy: {
      title: 'كوميدي',
      badge: '😂',
      sub: 'ضحك وميمز ومقالب مصرية',
      art: '/reels-art/comedy.svg',
      tone: 'tone-amber'
    }
  };

  if (showCategoryHub) {
    const gridCats = REEL_CATEGORIES.filter((c) => c.id !== 'all' && c.id !== 'offline');
    return (
      <div className="reels-hub-page cyber-reels-hub" dir="rtl">
        {/* Top Bar: Back Circle | Title | My Account Box with Crown */}
        <div className="rh-topbar">
          <button type="button" className="rh-back-circle" onClick={() => onBack?.()} title="رجوع">
            <ArrowRight size={20} />
          </button>

          <h3 className="rh-title">
            <span className="rh-pink">ريلز</span> شات إيجي – اختار{' '}
            <span className="rh-pink">الفئة</span>
          </h3>

          <button
            type="button"
            className="rh-account-box"
            onClick={() =>
              user &&
              setViewingProfile({
                uid: user.uid,
                name: myProfile?.displayName || user.displayName || 'حسابي',
                photo: myProfile?.avatarUrl || user.photoURL || ''
              })
            }
          >
            <Crown size={12} className="rh-acc-crown" />
            <User size={16} />
            <span>حسابي</span>
          </button>
        </div>

        <div className="rh-scroll-wrap">
          {/* Glowing Neon Search Pill */}
          <form className="rh-search-bar" onSubmit={handleSubmitReelsSearch}>
            <Search size={18} className="rh-search-ico" />
            <input
              type="text"
              className="rh-search-input"
              placeholder="ابحث عن أي ريل (مثلاً: سورة الكهف، ون بيس...)"
              value={searchInput}
              maxLength={100}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="rh-search-btn" disabled={!searchInput.trim()}>
              بحث
            </button>
          </form>

          {/* Featured Neon Clapperboard Hero Banner (Opens "الكل" All Reels) */}
          <button
            type="button"
            className="rh-hero-banner"
            onClick={() => {
              setActiveSearchQuery('');
              setSelectedCategory('all');
              setShowCategoryHub(false);
            }}
          >
            <img src="/reels-art/hero.jpg" alt="" className="rh-hero-img" loading="eager" decoding="async" />
            <div className="rh-hero-shade" />
            <div className="rh-hero-text">
              <Crown size={24} className="rh-hero-crown" />
              <strong>اختر فئتك المفضلة</strong>
              <span>واستمتع بريلز مميز</span>
            </div>
          </button>

          {/* Live 24h Stories Strip (compact, only when user/stories present) */}
          <div className="reels-hub-stories rh-stories-row">
            <button
              type="button"
              className="story-bubble add-mine"
              onClick={() =>
                user &&
                setViewingProfile({
                  uid: user.uid,
                  name: myProfile?.displayName || user.displayName || 'حسابي',
                  photo: myProfile?.avatarUrl || user.photoURL || ''
                })
              }
            >
              <div className="story-bubble-ring mine">
                <Plus size={18} />
              </div>
              <span>ستوري +</span>
            </button>
            {activeStories.map((st) => (
              <button
                key={st.id}
                type="button"
                className="story-bubble"
                onClick={() =>
                  setViewingProfile({
                    uid: st.authorUid,
                    name: st.authorName,
                    photo: st.authorAvatar || ''
                  })
                }
              >
                <div className="story-bubble-ring active">
                  {st.authorAvatar ? (
                    <img src={st.authorAvatar} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    <span>{String(st.authorName || 'م').slice(0, 1)}</span>
                  )}
                </div>
                <span>{st.authorName.slice(0, 12)}</span>
              </button>
            ))}
          </div>

          {/* 2-Column Illustrated Neon Category Cards (4-col on wide laptop!) */}
          <div className="rh-cat-grid">
            {gridCats.map((cat) => {
              const meta = HUB_CAT_META[cat.id] || {
                title: cat.label,
                badge: '',
                sub: 'فيديوهات مخصصة غير مكررة',
                art: '/reels-art/hero.jpg',
                tone: 'tone-violet'
              };
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`rh-cat-card ${meta.tone}`}
                  onClick={() => {
                    setActiveSearchQuery('');
                    setSelectedCategory(cat.id);
                    setShowCategoryHub(false);
                  }}
                >
                  <img src={meta.art} alt="" className="rh-cat-art" loading="lazy" decoding="async" />
                  <div className="rh-cat-shade" />
                  <div className="rh-cat-content">
                    <div className="rh-cat-title-row">
                      {meta.badge && <span className="rh-cat-emoji">{meta.badge}</span>}
                      <strong>{meta.title}</strong>
                    </div>
                    <span className="rh-cat-sub">{meta.sub}</span>
                  </div>
                  <span className="rh-cat-arrow">
                    <ArrowRight size={13} />
                  </span>
                </button>
              );
            })}
          </div>

          <AdBannerSlot slotKey="reels-hub" height={115} />

          {/* Full-Width Glowing OFFLINE Banner */}
          <button
            type="button"
            className="rh-offline-banner"
            onClick={() => {
              setActiveSearchQuery('');
              setSelectedCategory('offline');
              setShowCategoryHub(false);
            }}
          >
            <span className="rh-offline-plate">
              <span className="rh-offline-arrow">
                <ArrowRight size={13} />
              </span>
              <strong>OFFLINE</strong>
            </span>
            <div className="rh-offline-text">
              <strong>بدون نت</strong>
              <span>شاهد بدون إنترنت وتجدد تلقائي</span>
            </div>
            <span className="rh-offline-ico">
              <WifiOff size={32} />
            </span>
          </button>

          {/* Neon Skyline Footer */}
          <div className="rh-footer">
            <Crown size={18} color="#facc15" style={{ filter: 'drop-shadow(0 0 10px rgba(250,204,21,0.9))' }} />
            <span>
              <strong style={{ color: '#e879f9' }}>ChatEGY</strong> ، عالم ترفيهي لا ينتهي
            </span>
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
              setShowCategoryHub(false);
              setPublishOpen(true);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="reels-stage" style={{ background: '#000' }}>
      {/* Floating Translucent Categories Pill Bar (overlays top of video — 0px wasted height!) */}
      <div className="reels-category-float-bar">
        {activeSearchQuery && (
          <button
            type="button"
            className="reels-cat-pill active"
            onClick={() => setActiveSearchQuery('')}
            title="مسح البحث"
          >
            🔍 {activeSearchQuery} ✕
          </button>
        )}
        {REEL_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`reels-cat-pill ${!activeSearchQuery && selectedCategory === cat.id ? 'active' : ''}`}
            onClick={() => {
              setActiveSearchQuery('');
              setSelectedCategory(cat.id);
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Expandable Floating Search Bar over full-screen Reels */}
      {searchBarOpen && (
        <form
          className="reels-float-search-bar"
          onSubmit={handleSubmitReelsSearch}
          onClick={(e) => e.stopPropagation()}
        >
          <Search size={15} color="#6ee7b7" />
          <input
            type="text"
            autoFocus
            className="reels-hub-search-input"
            placeholder="ابحث عن أي ريل..."
            value={searchInput}
            maxLength={100}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="submit" className="btn-primary reels-hub-search-btn" disabled={!searchInput.trim()}>
            بحث
          </button>
          <button type="button" className="icon-btn" onClick={() => setSearchBarOpen(false)}>
            <X size={15} />
          </button>
        </form>
      )}

      {!clearScreen && selectedCategory === 'offline' && !activeSearchQuery && (
        <div
          style={{
            position: 'absolute',
            top: 62,
            left: 10,
            right: 10,
            zIndex: 18,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            padding: '8px 10px',
            borderRadius: 14,
            background: 'rgba(9, 17, 32, 0.84)',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            backdropFilter: 'blur(12px)'
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#6ee7b7' }}>
              📴 محفوظ: {offlineReels.length} فيديو
            </span>
            {!syncingOffline ? (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => syncFreshOfflinePack(reels, true, 20, offlineDownloadCategory)}
                >
                  ⬇️ +20 فيديو جديد
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '4px 11px', fontSize: 11.5 }}
                  onClick={() => syncFreshOfflinePack(reels, true, 520, offlineDownloadCategory)}
                >
                  🚀 تحميل 500+
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 10px', fontSize: 11.5, borderColor: '#f87171', color: '#fecaca' }}
                onClick={stopOfflineDownload}
              >
                ⏹️ إيقاف التحميل
              </button>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              gap: 5,
              width: '100%',
              overflowX: 'auto',
              paddingBottom: 2,
              justifyContent: 'flex-start',
              scrollbarWidth: 'none'
            }}
          >
            {OFFLINE_DOWNLOAD_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                disabled={syncingOffline}
                onClick={() => setOfflineDownloadCategory(cat.id)}
                style={{
                  flex: '0 0 auto',
                  padding: '3px 9px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border:
                    offlineDownloadCategory === cat.id
                      ? '1px solid #34d399'
                      : '1px solid rgba(148, 163, 184, 0.28)',
                  background:
                    offlineDownloadCategory === cat.id
                      ? 'rgba(16, 185, 129, 0.28)'
                      : 'rgba(15, 23, 42, 0.65)',
                  color: offlineDownloadCategory === cat.id ? '#a7f3d0' : '#cbd5e1'
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {offlineStatusMsg && (
            <div style={{ width: '100%', textAlign: 'center', fontSize: 11.5, color: '#a7f3d0' }}>
              {offlineStatusMsg}
            </div>
          )}
        </div>
      )}

      {/* Vertical Snap-Scroll Reels Feed (100% full-screen edge-to-edge!) */}
      <div ref={feedRef} className="reels-feed" onScroll={handleFeedScroll}>
        {feedItems.length === 0 ? (
          <div className="reel-slide">
            {selectedCategory === 'offline' && !activeSearchQuery ? (
              <div className="community-empty" style={{ flexDirection: 'column', gap: 12, padding: '0 16px' }}>
                <WifiOff size={34} color="#34d399" />
                <div>
                  مفيش فيديوهات محفوظة لـ بدون نت لسه!
                  <br />
                  اختار التصنيف اللي عايز تحمله واضغط تحميل 📴🔥
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 360 }}>
                  {OFFLINE_DOWNLOAD_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={syncingOffline}
                      onClick={() => setOfflineDownloadCategory(cat.id)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border:
                          offlineDownloadCategory === cat.id
                            ? '1.5px solid #34d399'
                            : '1px solid rgba(148, 163, 184, 0.3)',
                        background:
                          offlineDownloadCategory === cat.id
                            ? 'rgba(16, 185, 129, 0.28)'
                            : 'rgba(15, 23, 42, 0.7)',
                        color: offlineDownloadCategory === cat.id ? '#a7f3d0' : '#cbd5e1'
                      }}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={syncingOffline}
                    onClick={() => syncFreshOfflinePack(reels, true, 20, offlineDownloadCategory)}
                  >
                    <RefreshCw size={14} />{' '}
                    {syncingOffline ? 'جاري التحميل...' : 'تحميل 20 فيديو 🔄'}
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={syncingOffline}
                    onClick={() => syncFreshOfflinePack(reels, true, 520, offlineDownloadCategory)}
                  >
                    🚀 تحميل 500+ فيديو
                  </button>
                </div>
                {offlineStatusMsg && (
                  <div style={{ fontSize: 13, color: '#6ee7b7', marginTop: 4 }}>{offlineStatusMsg}</div>
                )}
              </div>
            ) : loadingFeed ? (
              <div className="reel-silent-stage" aria-hidden="true" />
            ) : (
              <div className="community-empty" style={{ flexDirection: 'column', gap: 12 }}>
                مفيش نتائج — جرب كلمة بحث تانية أو اضغط علامة البيت تحت!
              </div>
            )}
          </div>
        ) : (
          feedItems.map((item, idx) =>
            item.kind === 'ad' ? (
              <ReelSponsorAdSlide key={item.key} isActive={idx === activeIndex} slideKey={item.key} />
            ) : (
              <ErrorBoundary key={item.key} mode="reel">
              <ReelItemCard
                key={item.key}
                reel={item.reel}
                isActive={idx === activeIndex}
                isPreload={preloadIndices.has(idx)}
                user={user}
                isOwner={isOwner}
                clearScreen={clearScreen}
                onToggleClearScreen={() => setClearScreen((v) => !v)}
                onOpenComments={(r) => setCommentReel(r)}
                onDeleteReel={handleDeleteReel}
                onSaveOffline={async (r, blob) => {
                  const ok = await saveOfflineReel(r, blob);
                  if (ok) await refreshOfflineList();
                  return ok;
                }}
                onRemoveOffline={async (id) => {
                  await deleteOfflineReel(id);
                  await refreshOfflineList();
                }}
                onVideoEnded={() => scrollToSlide(idx + 1)}
                onAskAi={(r, frame) => {
                  setAiReel(r);
                  setAiFrame(frame || '');
                  setAiMsgs([]);
                }}
              />
              </ErrorBoundary>
            )
          )
        )}
      </div>

      {/* Floating Transparent Bottom Overlay Buttons (hidden in الشاشة الخيالية mode!) */}
      {clearScreen ? (
        <button
          type="button"
          className="reel-exit-clear-btn"
          onClick={() => setClearScreen(false)}
          title="إظهار الأزرار والخروج من الشاشة الخيالية"
        >
          ✨ إظهار الأزرار
        </button>
      ) : (
      <div className="reels-floating-bottom-nav">
        <button
          type="button"
          className="reels-float-btn"
          onClick={() => setShowCategoryHub(true)}
          title="قائمة الفئات"
          aria-label="الفئات"
        >
          <LayoutGrid size={19} />
        </button>

        <button
          type="button"
          className="reels-float-btn"
          onClick={() => setSearchBarOpen((v) => !v)}
          title="بحث في الريلز"
          aria-label="بحث"
        >
          <Search size={19} />
        </button>

        <button
          type="button"
          className="reels-float-btn publish"
          onClick={() => {
            setErrorMsg('');
            setReviewMsg('');
            setPublishOpen(true);
          }}
          title="نشر ريل من المعرض"
        >
          <Plus size={16} />
          <span>نشر ريل</span>
        </button>

        <button
          type="button"
          className="reels-float-btn"
          onClick={() => {
            if (selectedCategory === 'offline' && !activeSearchQuery) {
              syncFreshOfflinePack(reels, true, 20, offlineDownloadCategory);
            } else {
              loadCategoryReels(selectedCategory, true, null, true);
            }
            scrollToSlide(0);
          }}
          disabled={loadingFeed || syncingOffline}
          title={selectedCategory === 'offline' ? 'تجديد فيديوهات بدون نت' : 'تحديث كل الفيديوهات'}
          aria-label="تحديث الفيديوهات"
        >
          <Home size={20} />
        </button>
      </div>
      )}

      {/* Persistent back button — ALWAYS visible, even in الشاشة الخيالية / while loading */}
      <button
        type="button"
        className="reels-float-btn reels-always-back"
        onClick={() => onBack?.()}
        title="رجوع"
        aria-label="رجوع"
      >
        <ArrowRight size={22} />
      </button>

      {/* Publish Reel From Gallery + Full AI Safety Check Sheet */}
      {publishOpen && (
        <div className="reels-sheet-backdrop" onClick={() => !publishStage && setPublishOpen(false)}>
          <form
            className="reels-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePublishReel}
          >
            <div className="reels-sheet-head">
              <h4>🎬 نشر ريل من المعرض (يشتغل أونلاين وبدون نت!)</h4>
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

      {/* Native ChatEGY Comments Drawer (clickable user accounts!) */}
      {commentReel && (
        <div className="reels-sheet-backdrop" onClick={() => setCommentReel(null)}>
          <div className="reels-sheet comments-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reels-sheet-head">
              <h4>💬 تعليقات شات إيجي ({comments.length})</h4>
              <button type="button" className="icon-btn" onClick={() => setCommentReel(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="reels-comments-list">
              {comments.length === 0 ? (
                <div className="community-empty">كن أول واحد يكتب تعليق على الريل ده في شات إيجي! 💬</div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="reel-comment-row">
                    <button
                      type="button"
                      className="reel-comment-author-btn"
                      onClick={() =>
                        c.authorUid &&
                        setViewingProfile({
                          uid: c.authorUid,
                          name: c.authorName,
                          photo: c.authorPhoto || ''
                        })
                      }
                    >
                      {c.authorPhoto ? (
                        <img src={c.authorPhoto} alt="" className="reel-comment-avatar" referrerPolicy="no-referrer" />
                      ) : (
                        <span className="reel-comment-avatar fallback">
                          {String(c.authorName || 'م').slice(0, 1)}
                        </span>
                      )}
                      <strong>{c.authorName}</strong>
                    </button>
                    <span>{c.text}</span>
                  </div>
                ))
              )}
            </div>
            <form className="community-composer" onSubmit={handleSendComment}>
              <input
                type="text"
                className="community-input"
                placeholder="اكتب تعليقك بحسابك..."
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

      {/* Ask ChatEGY AI about the current Reel on screen! */}
      {aiReel && (
        <div className="reels-sheet-backdrop" onClick={() => setAiReel(null)}>
          <div className="reels-sheet comments-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reels-sheet-head">
              <h4>🤖 اسأل شات إيجي AI عن الفيديو ده</h4>
              <button type="button" className="icon-btn" onClick={() => setAiReel(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="reel-ai-quick-chips">
              <button
                type="button"
                className="reel-ai-chip"
                disabled={aiBusy}
                onClick={() => handleAskReelAi('إيه اللي بيحصل في الفيديو ده؟ اشرحهولي بسرعة!')}
              >
                👀 إيه اللي في الفيديو ده؟
              </button>
              <button
                type="button"
                className="reel-ai-chip"
                disabled={aiBusy}
                onClick={() => handleAskReelAi('مين الشخصية أو إيه اسم الفيلم / الأنمي / العمل اللي في الفيديو؟')}
              >
                🔍 اسم العمل / الشخصية إيه؟
              </button>
              <button
                type="button"
                className="reel-ai-chip"
                disabled={aiBusy}
                onClick={() => handleAskReelAi('اديني معلومات زيادة مفيدة عن موضوع الفيديو ده!')}
              >
                💡 معلومات زيادة
              </button>
            </div>

            <div className="reels-comments-list">
              {aiMsgs.length === 0 ? (
                <div className="community-empty">
                  أنا شايف الفيديو اللي قدامك دلوقتي 👀✨ — اختار سؤال سريع فوق أو اكتب أي سؤال عايز تسأله!
                </div>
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
                handleAskReelAi();
              }}
            >
              <input
                type="text"
                className="community-input"
                placeholder="اسأل شات إيجي أي سؤال عن الفيديو ده..."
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

      {viewingProfile && (
        <ProfileModal
          user={user}
          isOwner={isOwner}
          targetUid={viewingProfile.uid}
          fallbackName={viewingProfile.name}
          fallbackPhoto={viewingProfile.photo}
          onClose={() => setViewingProfile(null)}
          onOpenReelsUpload={() => setPublishOpen(true)}
        />
      )}
    </div>
  );
}
