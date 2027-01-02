// Unified Device Notifications Engine for ChatEGY (Android APK Native + Web/PWA Service Worker + Desktop)

let permissionListenerBound = false;
let lastChimeAt = 0;

function playSoftNotificationChime() {
  try {
    const now = Date.now();
    if (now - lastChimeAt < 1800) return;
    lastChimeAt = now;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => ctx.close().catch(() => {}), 400);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export function initDeviceNotificationPermission() {
  if (typeof window === 'undefined') return;

  // 1. Inside Android APK: ask native Android 13+ notification permission if available
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.requestNotificationPermission === 'function') {
      window.ChatEGYNative.requestNotificationPermission();
    }
  } catch {
    // ignore
  }

  // 2. Web / PWA / Desktop: request Notification permission on first user tap/click
  if (!('Notification' in window) || Notification.permission !== 'default' || permissionListenerBound) {
    return;
  }
  permissionListenerBound = true;

  const askOnce = () => {
    window.removeEventListener('pointerdown', askOnce);
    window.removeEventListener('click', askOnce);
    try {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    } catch {
      // ignore
    }
  };
  window.addEventListener('pointerdown', askOnce, { once: true, passive: true });
  window.addEventListener('click', askOnce, { once: true, passive: true });
}

export function sendDeviceNotification({ title, body, tag = 'chategy-msg' }) {
  if (typeof window === 'undefined') return;
  const cleanTitle = String(title || 'ChatEGY').trim().slice(0, 80);
  const cleanBody = String(body || 'رسالة جديدة').trim().slice(0, 180);

  // 1. Native Android APK system notification (heads-up banner + sound + vibration)
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.showNotification === 'function') {
      window.ChatEGYNative.showNotification(cleanTitle, cleanBody, String(tag || 'chategy-msg'));
      return;
    }
  } catch {
    // fall through to Web Notification API
  }

  // 2. Web / PWA / Desktop Notification API
  if ('Notification' in window && Notification.permission === 'granted') {
    const opts = {
      body: cleanBody,
      icon: '/icon-192.png?v=4',
      badge: '/icon-192.png?v=4',
      tag: String(tag || 'chategy-msg'),
      renotify: true,
      dir: 'rtl',
      lang: 'ar',
      vibrate: [160, 80, 160]
    };
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready
          .then((reg) => {
            if (reg && typeof reg.showNotification === 'function') {
              return reg.showNotification(cleanTitle, opts);
            }
            new Notification(cleanTitle, opts);
            return null;
          })
          .catch(() => {
            try {
              new Notification(cleanTitle, opts);
            } catch {
              // ignore
            }
          });
      } else {
        new Notification(cleanTitle, opts);
      }
    } catch {
      // ignore
    }
  }

  playSoftNotificationChime();
}
