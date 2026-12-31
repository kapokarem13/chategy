import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';

const avatarMemoryCache = new Map(); // uid -> string (avatarUrl)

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
          const url = snap.exists() ? String(snap.data()?.avatarUrl || '').trim() : '';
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
