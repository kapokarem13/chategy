// Unified Device Notifications & App Icon Badge Engine for ChatEGY
// Supports: Native Android APK + Web/PWA Service Worker + Desktop + App Icon Badging API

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

export function isAndroidApk() {
  return typeof window !== 'undefined' && Boolean(window.ChatEGYNative || window.AndroidBridge);
}

export function isDeviceNotificationGranted() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.isNotificationGranted === 'function') {
      return Boolean(window.ChatEGYNative.isNotificationGranted());
    }
  } catch {
    // ignore
  }
  if ('Notification' in window) {
    return Notification.permission === 'granted';
  }
  return false;
}

export async function requestDeviceNotificationNow() {
  if (typeof window === 'undefined') return false;

  // 1. Inside Android APK
  try {
    if (window.ChatEGYNative) {
      if (typeof window.ChatEGYNative.requestNotificationPermission === 'function') {
        window.ChatEGYNative.requestNotificationPermission();
      }
      if (
        typeof window.ChatEGYNative.isNotificationGranted === 'function' &&
        window.ChatEGYNative.isNotificationGranted()
      ) {
        return true;
      }
      // Give Android permission dialog a moment; if still not granted on older denied state, caller can offer settings
      return true;
    }
  } catch {
    // ignore
  }

  // 2. Web / PWA / Desktop
  if ('Notification' in window) {
    try {
      if (Notification.permission === 'granted') return true;
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        sendDeviceNotification({
          title: '✅ تم تفعيل إشعارات ChatEGY!',
          body: 'هيوصلك إشعار فوري بكل رسالة جديدة وكل تحديث للتطبيق 🔔',
          tag: 'chategy-welcome-notif'
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
  return false;
}

export function openAndroidNotificationSettings() {
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.openNotificationSettings === 'function') {
      window.ChatEGYNative.openNotificationSettings();
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function initDeviceNotificationPermission() {
  if (typeof window === 'undefined') return;

  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.requestNotificationPermission === 'function') {
      window.ChatEGYNative.requestNotificationPermission();
    }
  } catch {
    // ignore
  }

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

// Sync unread badge number on the App Icon OUTSIDE the app (PWA Badging API + Native Android APK Launcher Badge!)
export function syncAppIconBadge(count) {
  if (typeof window === 'undefined') return;
  const safeCount = Math.max(0, Math.min(999, Number(count) || 0));

  // 1. Native Android APK launcher badge + notification number
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.setAppBadge === 'function') {
      window.ChatEGYNative.setAppBadge(safeCount);
    }
  } catch {
    // ignore
  }

  // 2. Web / PWA / Edge / Chrome / Windows Store Badging API
  try {
    if (typeof navigator !== 'undefined') {
      if (safeCount > 0 && typeof navigator.setAppBadge === 'function') {
        navigator.setAppBadge(safeCount).catch(() => {});
      } else if (safeCount === 0 && typeof navigator.clearAppBadge === 'function') {
        navigator.clearAppBadge().catch(() => {});
      }
    }
  } catch {
    // ignore
  }

  // 3. Browser tab title unread prefix
  try {
    const baseTitle = 'ChatEGY — أول ذكاء اصطناعي مصري + ريلز وشات أونلاين';
    document.title = safeCount > 0 ? `(${safeCount}) ${baseTitle}` : baseTitle;
  } catch {
    // ignore
  }
}

export function sendDeviceNotification({ title, body, tag = 'chategy-msg', badgeCount = 0 }) {
  if (typeof window === 'undefined') return;
  const cleanTitle = String(title || 'ChatEGY').trim().slice(0, 80);
  const cleanBody = String(body || 'رسالة جديدة').trim().slice(0, 180);

  // 1. Native Android APK system notification (heads-up banner + sound + vibration + icon badge)
  try {
    if (window.ChatEGYNative && typeof window.ChatEGYNative.showNotification === 'function') {
      window.ChatEGYNative.showNotification(cleanTitle, cleanBody, String(tag || 'chategy-msg'));
      if (badgeCount > 0 && typeof window.ChatEGYNative.setAppBadge === 'function') {
        window.ChatEGYNative.setAppBadge(badgeCount);
      }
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
