// IndexedDB cache for ChatEGY Offline Reels ("فيديوهات بدون نت")
const DB_NAME = 'chategy_offline_reels_db';
const DB_VERSION = 1;
const STORE_NAME = 'videos';
const MAX_OFFLINE_VIDEOS = 600;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB open failed'));
  });
}

export async function getAllOfflineReels() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineReel(meta, blob) {
  try {
    if (!meta?.id || !blob) return false;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id: String(meta.id),
        caption: String(meta.caption || '🎬 فيديو بدون نت').slice(0, 160),
        authorName: String(meta.authorName || 'عضو ChatEGY').slice(0, 60),
        authorPhoto: String(meta.authorPhoto || ''),
        mimeType: blob.type || meta.mimeType || 'video/mp4',
        blob,
        savedAt: Date.now()
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });

    // Keep cache fresh & bounded to MAX_OFFLINE_VIDEOS (newest videos replace oldest)
    const all = await getAllOfflineReels();
    if (all.length > MAX_OFFLINE_VIDEOS) {
      const toEvict = all.slice(MAX_OFFLINE_VIDEOS);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const old of toEvict) store.delete(old.id);
    }
    return true;
  } catch {
    return false;
  }
}

export async function deleteOfflineReel(id) {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(id));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
    return true;
  } catch {
    return false;
  }
}
