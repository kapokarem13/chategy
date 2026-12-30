import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where
} from 'firebase/firestore';
import {
  Camera,
  Check,
  Edit3,
  Film,
  Image as ImageIcon,
  Play,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X
} from 'lucide-react';
import { db } from './firebase';

const STORY_COLORS = [
  'linear-gradient(135deg,#0f766e,#06b6d4)',
  'linear-gradient(135deg,#7c3aed,#ec4899)',
  'linear-gradient(135deg,#ea580c,#facc15)',
  'linear-gradient(135deg,#1d4ed8,#06b6d4)',
  'linear-gradient(135deg,#be123c,#fb7185)'
];

function compressImageFile(file, maxW = 640, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxW / (img.width || maxW));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر قراءة الصورة'));
    };
    img.src = url;
  });
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function ProfileVideoCard({ reel, canDelete, onDelete }) {
  const [blobUrl, setBlobUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const loadVideo = async () => {
    if (blobUrl || loading || reel.mediaType !== 'upload') return;
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'reels', reel.id, 'chunks'));
      const ordered = snap.docs.map((d) => d.data()).sort((a, b) => (a.index || 0) - (b.index || 0));
      if (ordered.length > 0) {
        const bytes = base64ToUint8Array(ordered.map((c) => c.data || '').join(''));
        setBlobUrl(URL.createObjectURL(new Blob([bytes], { type: reel.mimeType || 'video/mp4' })));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  return (
    <div className="profile-video-card">
      {blobUrl ? (
        <video src={blobUrl} controls autoPlay playsInline className="profile-video-player" />
      ) : (
        <button type="button" className="profile-video-poster" onClick={loadVideo}>
          <Play size={28} fill="#fff" color="#fff" />
          <span>{loading ? 'جاري التحميل...' : 'تشغيل الفيديو'}</span>
        </button>
      )}
      <div className="profile-video-foot">
        <span className="profile-video-cap">{reel.caption || '🎬 فيديو'}</span>
        {canDelete && (
          <button type="button" className="community-del-btn" onClick={() => onDelete(reel.id)}>
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function ProfileModal({
  user,
  isOwner,
  targetUid,
  fallbackName = '',
  fallbackPhoto = '',
  onClose,
  onOpenReelsUpload
}) {
  const profileUid = targetUid || user?.uid || '';
  const isMyProfile = Boolean(user && profileUid === user.uid);

  const [profile, setProfile] = useState(null);
  const [followers, setFollowers] = useState([]);
  const [following, setFollowing] = useState([]);
  const [videos, setVideos] = useState([]);
  const [stories, setStories] = useState([]);
  const [editing, setEditing] = useState(false);

  const [nameDraft, setNameDraft] = useState('');
  const [handleDraft, setHandleDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Story creator & viewer
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyBg, setStoryBg] = useState(STORY_COLORS[0]);
  const [storyImgData, setStoryImgData] = useState('');
  const [viewingStoryIdx, setViewingStoryIdx] = useState(-1);

  const avatarInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const storyFileRef = useRef(null);

  // Subscribe to profile doc
  useEffect(() => {
    if (!user || !profileUid) return undefined;
    const ref = doc(db, 'userProfiles', profileUid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setProfile(d);
          setNameDraft(d.displayName || '');
          setHandleDraft(d.handle || '');
          setBioDraft(d.bio || '');
        } else {
          const defName = (isMyProfile ? user.displayName : fallbackName) || 'مستخدم ChatEGY';
          const defHandle =
            (isMyProfile ? (user.email || '').split('@')[0] : '')
              .replace(/[^a-zA-Z0-9_]/g, '')
              .toLowerCase()
              .slice(0, 20) || `user_${profileUid.slice(0, 6)}`;
          const defAvatar =
            (isMyProfile ? user.photoURL : fallbackPhoto) || '';
          const init = {
            uid: profileUid,
            displayName: defName.slice(0, 60),
            handle: defHandle,
            bio: '',
            avatarUrl: defAvatar.startsWith('https://') ? defAvatar : '',
            coverUrl: '',
            updatedAt: Date.now()
          };
          setProfile(init);
          setNameDraft(init.displayName);
          setHandleDraft(init.handle);
          setBioDraft('');
          if (isMyProfile) {
            setDoc(ref, init).catch(() => {});
          }
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user, profileUid, isMyProfile, fallbackName, fallbackPhoto]);

  // Subscribe to followers, following, videos, and active 24h stories
  useEffect(() => {
    if (!user || !profileUid) return undefined;
    const unsubFollowers = onSnapshot(
      collection(db, 'userProfiles', profileUid, 'followers'),
      (snap) => setFollowers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubFollowing = onSnapshot(
      collection(db, 'userProfiles', profileUid, 'following'),
      (snap) => setFollowing(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubVideos = onSnapshot(
      query(collection(db, 'reels'), where('authorUid', '==', profileUid), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setVideos(list);
      },
      () => {}
    );
    const unsubStories = onSnapshot(
      query(collection(db, 'stories'), where('authorUid', '==', profileUid), limit(20)),
      (snap) => {
        const now = Date.now();
        const active = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => (s.expiresAt || 0) > now)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setStories(active);
      },
      () => {}
    );
    return () => {
      unsubFollowers();
      unsubFollowing();
      unsubVideos();
      unsubStories();
    };
  }, [user, profileUid]);

  const isFollowing = Boolean(user && followers.some((f) => f.id === user.uid));

  const saveProfileFields = async (overrides = {}) => {
    if (!user || !isMyProfile) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const cleanName = String(overrides.displayName ?? nameDraft ?? user.displayName ?? 'مستخدم')
        .trim()
        .slice(0, 60) || 'مستخدم';
      const cleanHandle = String(overrides.handle ?? handleDraft ?? `user_${user.uid.slice(0, 6)}`)
        .trim()
        .replace(/[^a-zA-Z0-9_]/g, '')
        .toLowerCase()
        .slice(0, 32) || `user_${user.uid.slice(0, 6)}`;
      const payload = {
        uid: user.uid,
        displayName: cleanName,
        handle: cleanHandle,
        bio: String(overrides.bio ?? bioDraft ?? '').trim().slice(0, 220),
        avatarUrl: overrides.avatarUrl !== undefined ? overrides.avatarUrl : profile?.avatarUrl || '',
        coverUrl: overrides.coverUrl !== undefined ? overrides.coverUrl : profile?.coverUrl || '',
        updatedAt: Date.now()
      };
      await setDoc(doc(db, 'userProfiles', user.uid), payload);
      setEditing(false);
      setNotice('✅ تم حفظ بيانات حسابك!');
      setTimeout(() => setNotice(''), 2500);
    } catch (err) {
      console.warn('Save profile error:', err);
      setErrorMsg('تعذر حفظ التعديلات — جرب صورة أصغر شوية.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImageFile(file, 320, 0.78);
      if (dataUrl.length > 270000) {
        setErrorMsg('الصورة كبيرة شوية، جرب صورة تانية.');
        return;
      }
      await saveProfileFields({ avatarUrl: dataUrl });
    } catch {
      setErrorMsg('تعذر رفع صورة البروفايل.');
    }
  };

  const handlePickCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImageFile(file, 900, 0.74);
      if (dataUrl.length > 440000) {
        setErrorMsg('صورة الغلاف كبيرة شوية، جرب صورة تانية.');
        return;
      }
      await saveProfileFields({ coverUrl: dataUrl });
    } catch {
      setErrorMsg('تعذر رفع صورة الغلاف.');
    }
  };

  const handleToggleFollow = async () => {
    if (!user || isMyProfile || followBusy || !profileUid) return;
    setFollowBusy(true);
    setErrorMsg('');
    try {
      const followerRef = doc(db, 'userProfiles', profileUid, 'followers', user.uid);
      const followingRef = doc(db, 'userProfiles', user.uid, 'following', profileUid);
      if (isFollowing) {
        await Promise.all([deleteDoc(followerRef), deleteDoc(followingRef)]);
      } else {
        const now = Date.now();
        const myName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
        const targetName = String(profile?.displayName || fallbackName || 'مستخدم').trim().slice(0, 60) || 'مستخدم';
        await Promise.all([
          setDoc(followerRef, { uid: user.uid, displayName: myName, createdAt: now }),
          setDoc(followingRef, { uid: profileUid, displayName: targetName, createdAt: now })
        ]);
      }
    } catch (err) {
      console.warn('Follow error:', err);
      setErrorMsg('تعذر تنفيذ المتابعة دلوقتي.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handlePickStoryImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImageFile(file, 720, 0.75);
      if (dataUrl.length > 490000) {
        setErrorMsg('صورة الستوري كبيرة شوية، اختار صورة أصغر.');
        return;
      }
      setStoryImgData(dataUrl);
      setErrorMsg('');
    } catch {
      setErrorMsg('تعذر قراءة صورة الستوري.');
    }
  };

  const handlePublishStory = async (e) => {
    e.preventDefault();
    if (!user || !isMyProfile || saving) return;
    const cleanCap = storyCaption.trim().slice(0, 220);
    if (!storyImgData && !cleanCap) {
      setErrorMsg('اختار صورة أو اكتب كلام للستوري الأول.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const now = Date.now();
      await addDoc(collection(db, 'stories'), {
        authorUid: user.uid,
        authorName: String(profile?.displayName || user.displayName || 'مستخدم').trim().slice(0, 60) || 'مستخدم',
        authorAvatar: profile?.avatarUrl || '',
        mediaType: storyImgData ? 'image' : 'text',
        imageData: storyImgData || '',
        caption: cleanCap,
        bgColor: storyBg,
        createdAt: now,
        expiresAt: now + 86400000
      });
      setStoryCaption('');
      setStoryImgData('');
      setStoryComposerOpen(false);
      setNotice('⭕ تم نشر الستوري لمدة 24 ساعة!');
      setTimeout(() => setNotice(''), 2500);
    } catch (err) {
      console.warn('Publish story error:', err);
      setErrorMsg('تعذر نشر الستوري دلوقتي.');
    } finally {
      setSaving(false);
    }
  };

  const activeStory = viewingStoryIdx >= 0 ? stories[viewingStoryIdx] : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card profile-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Calm 3D Animated Aurora & Depth Scene Background */}
        <div className="profile-3d-scene" aria-hidden="true">
          <div className="profile-3d-orb orb-1" />
          <div className="profile-3d-orb orb-2" />
          <div className="profile-3d-orb orb-3" />
          <div className="profile-3d-ring ring-1" />
          <div className="profile-3d-ring ring-2" />
          <div className="profile-3d-grid" />
        </div>

        <button type="button" className="profile-close-fab" onClick={onClose} title="إغلاق">
          <X size={18} />
        </button>

        {/* Large Cover Photo Banner */}
        <div
          className="profile-cover-banner"
          style={
            profile?.coverUrl
              ? { backgroundImage: `url(${profile.coverUrl})` }
              : undefined
          }
        >
          {isMyProfile && (
            <>
              <input ref={coverInputRef} type="file" accept="image/*" hidden onChange={handlePickCover} />
              <button
                type="button"
                className="profile-cover-edit-btn"
                onClick={() => coverInputRef.current?.click()}
              >
                <Camera size={14} /> تغيير الغلاف
              </button>
            </>
          )}
        </div>

        {/* Profile Avatar + Story Ring */}
        <div className="profile-header-body">
          <div className="profile-avatar-row">
            <div
              className={`profile-avatar-ring ${stories.length > 0 ? 'has-story' : ''}`}
              onClick={() => stories.length > 0 && setViewingStoryIdx(0)}
              title={stories.length > 0 ? 'اضغط لمشاهدة الستوري ⭕' : ''}
            >
              {profile?.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="profile-avatar-img" referrerPolicy="no-referrer" />
              ) : (
                <div className="profile-avatar-fallback">
                  {String(profile?.displayName || 'م').slice(0, 1)}
                </div>
              )}
              {isMyProfile && (
                <>
                  <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={handlePickAvatar} />
                  <button
                    type="button"
                    className="profile-avatar-cam-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      avatarInputRef.current?.click();
                    }}
                    title="تغيير صورة البروفايل"
                  >
                    <Camera size={13} />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="profile-identity">
            <h3>{profile?.displayName || 'مستخدم ChatEGY'}</h3>
            <span className="profile-handle">@{profile?.handle || 'chategy'}</span>
            {profile?.bio && <p className="profile-bio">{profile.bio}</p>}
          </div>

          {/* Clean 3D Glass Stats Bar positioned cleanly BELOW identity (zero overlap!) */}
          <div className="profile-stats-row">
            <div className="profile-stat">
              <strong>{followers.length}</strong>
              <span>متابعين</span>
            </div>
            <div className="profile-stat">
              <strong>{following.length}</strong>
              <span>يتابع</span>
            </div>
            <div className="profile-stat">
              <strong>{videos.length}</strong>
              <span>فيديوهات</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="profile-actions-row">
            {isMyProfile ? (
              <>
                <button type="button" className="btn-secondary" onClick={() => setEditing((v) => !v)}>
                  <Edit3 size={14} /> {editing ? 'إلغاء' : 'تعديل الحساب'}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setStoryComposerOpen((v) => !v)}
                >
                  <Sparkles size={14} /> إضافة ستوري ⭕
                </button>
                {onOpenReelsUpload && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      onClose?.();
                      onOpenReelsUpload?.();
                    }}
                  >
                    <Film size={14} /> رفع فيديو 🎬
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className={isFollowing ? 'btn-secondary' : 'btn-primary'}
                disabled={followBusy}
                onClick={handleToggleFollow}
              >
                {isFollowing ? <UserCheck size={15} /> : <UserPlus size={15} />}
                {isFollowing ? 'متابَع ✓ (إلغاء المتابعة)' : 'متابعة +'}
              </button>
            )}
          </div>

          {notice && <div className="community-notice">{notice}</div>}
          {errorMsg && <div className="community-error">{errorMsg}</div>}

          {/* Edit Profile Form */}
          {editing && isMyProfile && (
            <form
              className="profile-edit-form"
              onSubmit={(e) => {
                e.preventDefault();
                saveProfileFields();
              }}
            >
              <input
                type="text"
                className="community-input"
                placeholder="اسمك على ChatEGY"
                value={nameDraft}
                maxLength={60}
                onChange={(e) => setNameDraft(e.target.value)}
              />
              <input
                type="text"
                className="community-input"
                placeholder="اليوزر نيم (بالإنجليزي بدون مسافات)"
                value={handleDraft}
                maxLength={32}
                onChange={(e) => setHandleDraft(e.target.value)}
              />
              <input
                type="text"
                className="community-input"
                placeholder="نبذة عنك (Bio)..."
                value={bioDraft}
                maxLength={220}
                onChange={(e) => setBioDraft(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={saving}>
                <Check size={14} /> {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </button>
            </form>
          )}

          {/* Story Composer */}
          {storyComposerOpen && isMyProfile && (
            <form className="profile-edit-form" onSubmit={handlePublishStory}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong>⭕ نشر ستوري جديدة (24 ساعة)</strong>
                <input ref={storyFileRef} type="file" accept="image/*" hidden onChange={handlePickStoryImage} />
                <button type="button" className="btn-secondary" onClick={() => storyFileRef.current?.click()}>
                  <ImageIcon size={14} /> {storyImgData ? 'تغيير الصورة' : 'صورة من المعرض'}
                </button>
              </div>
              {storyImgData && (
                <img src={storyImgData} alt="" style={{ maxHeight: 160, borderRadius: 12, objectFit: 'cover' }} />
              )}
              <input
                type="text"
                className="community-input"
                placeholder="اكتب كلام على الستوري..."
                value={storyCaption}
                maxLength={220}
                onChange={(e) => setStoryCaption(e.target.value)}
              />
              {!storyImgData && (
                <div style={{ display: 'flex', gap: 8 }}>
                  {STORY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setStoryBg(c)}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        background: c,
                        border: storyBg === c ? '2px solid #fff' : 'none',
                        cursor: 'pointer'
                      }}
                    />
                  ))}
                </div>
              )}
              <button type="submit" className="btn-primary" disabled={saving}>
                <Plus size={14} /> {saving ? 'جاري النشر...' : 'نشر الستوري ⭕'}
              </button>
            </form>
          )}

          {/* Active Stories Strip */}
          {stories.length > 0 && (
            <div className="profile-stories-strip">
              {stories.map((st, i) => (
                <button
                  key={st.id}
                  type="button"
                  className="profile-story-chip"
                  onClick={() => setViewingStoryIdx(i)}
                >
                  ⭕ ستوري #{i + 1}
                </button>
              ))}
            </div>
          )}

          {/* User's Full Videos Grid */}
          <div className="profile-videos-section">
            <h4>🎬 فيديوهات الصفحة ({videos.length})</h4>
            {videos.length === 0 ? (
              <div className="community-empty" style={{ padding: 18 }}>
                {isMyProfile
                  ? 'لسه منزلتش فيديوهات على صفحتك — اضغط "رفع فيديو 🎬" وانشر أول فيديو!'
                  : 'مفيش فيديوهات منشورة على الصفحة دي لسه.'}
              </div>
            ) : (
              <div className="profile-videos-grid">
                {videos.map((v) => (
                  <ProfileVideoCard
                    key={v.id}
                    reel={v}
                    canDelete={isMyProfile || isOwner}
                    onDelete={(id) => deleteDoc(doc(db, 'reels', id)).catch(() => {})}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Full-Screen Story Viewer Overlay */}
        {activeStory && (
          <div
            className="story-viewer-backdrop"
            style={{ background: activeStory.mediaType === 'text' ? activeStory.bgColor : '#000' }}
            onClick={() =>
              setViewingStoryIdx((idx) => (idx + 1 < stories.length ? idx + 1 : -1))
            }
          >
            <div className="story-viewer-top" onClick={(e) => e.stopPropagation()}>
              <strong>{activeStory.authorName}</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                {(isMyProfile || isOwner) && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'stories', activeStory.id)).catch(() => {});
                      setViewingStoryIdx(-1);
                    }}
                    title="حذف الستوري"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button type="button" className="icon-btn" onClick={() => setViewingStoryIdx(-1)}>
                  <X size={16} />
                </button>
              </div>
            </div>
            {activeStory.mediaType === 'image' && activeStory.imageData && (
              <img src={activeStory.imageData} alt="" className="story-viewer-img" />
            )}
            {activeStory.caption && (
              <div className="story-viewer-caption">{activeStory.caption}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
