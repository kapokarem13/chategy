import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc
} from 'firebase/firestore';
import { ChevronLeft, ChevronRight, Film, Search, X } from 'lucide-react';
import { db } from './firebase';

const FALLBACK_REELS = [
  { videoId: 'b7QlX3yR2xs', caption: '🎬 ريلز سوا على شات إيجي!' },
  { videoId: 'dQw4w9WgXcQ', caption: '🎵 شغّل وقلّب الريلز مع أصحابك لايف!' },
  { videoId: 'jNQXAC9IVRw', caption: '🎮 شارك اللحظة مع شلتك!' }
];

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

export default function WatchReelsTogether({ user, collectionName, docId, forceOpen, onCloseLocal }) {
  const [party, setParty] = useState(null);
  const [reels, setReels] = useState([]);
  const [egyptianReels, setEgyptianReels] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [hiddenKey, setHiddenKey] = useState('');

  useEffect(() => {
    fetch('/api/egyptian-reels')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.reels)) setEgyptianReels(d.reels);
      })
      .catch(() => {});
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
        if (d?.videoId) setParty(d);
        else setParty(null);
      },
      () => {}
    );
    return () => unsub();
  }, [user, collectionName, docId]);

  // Load community reels catalog for Next/Prev flipping together
  useEffect(() => {
    if (!user) return undefined;
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReels(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => unsub();
  }, [user]);

  const playlist = useMemo(() => {
    const merged = [...reels, ...egyptianReels];
    if (merged.length > 0) return merged;
    return FALLBACK_REELS;
  }, [reels, egyptianReels]);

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
  }, [forceOpen]);

  const partyKey = party ? `${party.videoId}_${party.updatedAt}` : '';
  const isHidden = Boolean(partyKey && hiddenKey === partyKey);

  if (!party && !forceOpen) return null;
  if (party && isHidden && !forceOpen) {
    return (
      <div className="watch-party-mini-bar">
        <span>🎬 أصحابك بيتفرجوا على ريل سوا دلوقتي</span>
        <button
          type="button"
          className="community-match-action accept"
          onClick={() => setHiddenKey('')}
        >
          شوف معاهم 🎬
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
    const target = playlist[nextIdx];
    publishWatchReel(target.videoId, target.caption);
  };

  const handleSearchAndPlay = async (e) => {
    e?.preventDefault();
    const raw = searchInput.trim();
    if (!raw || busy) return;
    setBusy(true);
    try {
      let vid = extractYouTubeId(raw);
      let title = raw;
      if (!vid) {
        const resp = await fetch('/api/search-song', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: raw })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.videoId) {
          vid = data.videoId;
          title = data.title || raw;
        }
      }
      if (vid) {
        await publishWatchReel(vid, title);
        setSearchInput('');
      }
    } finally {
      setBusy(false);
    }
  };

  const stopForEveryone = async () => {
    try {
      await deleteDoc(doc(db, collectionName, docId, 'watchParty', 'active'));
    } catch {
      // ignore
    }
    onCloseLocal?.();
  };

  return (
    <div className="watch-party-box">
      <div className="watch-party-head">
        <div className="watch-party-title">
          <Film size={15} color="#fb7185" />
          <span>
            ريلز سوا 🎬 {party?.caption ? `— ${party.caption.slice(0, 42)}` : ''}
          </span>
        </div>
        <div className="watch-party-btns">
          <button
            type="button"
            className="community-match-action"
            onClick={() => stepReel(-1)}
            title="الريل السابق للكل"
          >
            <ChevronRight size={13} /> السابق
          </button>
          <button
            type="button"
            className="community-match-action accept"
            onClick={() => stepReel(1)}
            title="الريل التالي للكل"
          >
            التالي <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            className="community-match-action"
            onClick={() => {
              setHiddenKey(partyKey);
              onCloseLocal?.();
            }}
            title="اخفيه عندي بس"
          >
            إخفاء
          </button>
          <button
            type="button"
            className="community-match-action danger"
            onClick={stopForEveryone}
            title="إغلاق الريل للكل"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {party?.videoId && (
        <iframe
          key={partyKey}
          className="watch-party-iframe"
          src={`https://www.youtube.com/embed/${party.videoId}?autoplay=1&rel=0&playsinline=1&loop=1&playlist=${party.videoId}&modestbranding=1`}
          title={party.caption || 'Watch Reels Together'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      )}

      <form className="watch-party-search" onSubmit={handleSearchAndPlay}>
        <input
          type="text"
          className="community-input"
          placeholder="شغّل أي فيديو أو ريل سوا (اكتب الاسم أو حط رابط يوتيوب)..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={busy || !searchInput.trim()}>
          <Search size={14} />
        </button>
      </form>
    </div>
  );
}
