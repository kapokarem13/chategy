const STORAGE_KEY = 'chategy_last_seen_v1';

export function loadLastSeenMap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLastSeenTimestamp(roomKey, ts = Date.now()) {
  if (!roomKey) return;
  try {
    const map = loadLastSeenMap();
    const prev = Number(map[roomKey] || 0);
    if (ts > prev) {
      map[roomKey] = ts;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('chategy-seen-updated'));
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function formatUnreadBadge(count) {
  const n = Number(count || 0);
  if (n <= 0) return '';
  return n > 99 ? '99+' : String(n);
}
