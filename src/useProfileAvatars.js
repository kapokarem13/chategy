import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';

const avatarMemoryCache = new Map(); // uid -> string (avatarUrl)
const lastSeenMemoryCache = new Map(); // uid -> number (updatedAt ms)

/**
 * Live-subscribes to userProfiles/{uid}.avatarUrl for any visible sender/friend UIDs
 * so custom uploaded profile photos automatically show next to every chat message & inbox row!
 */
export function useProfileAvatars(uids = [], enabled = true) {
  const uniqueKey = useMemo(() => {
    const set = new Set();
    (Array.isArray(uids) ? uids : []).forEach((id) => {
      const clean = String(id || '').trim();
      if (clean) set.add(clean);
    });
    return Array.from(set).sort().slice(0, 40).join(',');
  }, [uids]);

  const [avatars, setAvatars] = useState(() => {
    const init = {};
    avatarMemoryCache.forEach((v, k) => {
      init[k] = v;
    });
    return init;
  });

  useEffect(() => {
    if (!enabled || !uniqueKey) return undefined;
    const list = uniqueKey.split(',').filter(Boolean);
    const unsubs = list.map((uid) =>
      onSnapshot(
        doc(db, 'userProfiles', uid),
        (snap) => {
          const data = snap.exists() ? snap.data() : null;
          const url = data ? String(data.avatarUrl || '').trim() : '';
          const ts = data ? Number(data.updatedAt || 0) : 0;
          if (ts > 0) lastSeenMemoryCache.set(uid, ts);
          if (avatarMemoryCache.get(uid) !== url) {
            avatarMemoryCache.set(uid, url);
            setAvatars((prev) => (prev[uid] === url ? prev : { ...prev, [uid]: url }));
          }
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [uniqueKey, enabled]);

  return avatars;
}

/**
 * Live online status map ({ [uid]: boolean }) — true ONLY if user heartbeated within last 3 minutes!
 */
export function useProfilePresence(uids = [], enabled = true) {
  const uniqueKey = useMemo(() => {
    const set = new Set();
    (Array.isArray(uids) ? uids : []).forEach((id) => {
      const clean = String(id || '').trim();
      if (clean) set.add(clean);
    });
    return Array.from(set).sort().slice(0, 40).join(',');
  }, [uids]);

  const [lastSeenByUid, setLastSeenByUid] = useState(() => {
    const init = {};
    lastSeenMemoryCache.forEach((v, k) => {
      init[k] = v;
    });
    return init;
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !uniqueKey) return undefined;
    const list = uniqueKey.split(',').filter(Boolean);
    const unsubs = list.map((uid) =>
      onSnapshot(
        doc(db, 'userProfiles', uid),
        (snap) => {
          const ts = snap.exists() ? Number(snap.data()?.updatedAt || 0) : 0;
          lastSeenMemoryCache.set(uid, ts);
          setLastSeenByUid((prev) => (prev[uid] === ts ? prev : { ...prev, [uid]: ts }));
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [uniqueKey, enabled]);

  return useMemo(() => {
    const now = Date.now();
    const out = {};
    Object.entries(lastSeenByUid).forEach(([uid, ts]) => {
      out[uid] = ts > 0 && now - ts < 3 * 60 * 1000;
    });
    return out;
  }, [lastSeenByUid, tick]);
}
