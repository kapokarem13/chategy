import React, { useEffect, useState } from 'react';
import { Bell, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  isAndroidApk,
  isDeviceNotificationGranted,
  openAndroidNotificationSettings,
  requestDeviceNotificationNow,
  sendDeviceNotification
} from './deviceNotifications';

const WEB_SEEN_VER_KEY = 'chategy_seen_web_ver_v1';

export default function AppPromptsOverlay({ active = true }) {
  const [notifPromptOpen, setNotifPromptOpen] = useState(false);
  const [notifDeniedHint, setNotifDeniedHint] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null); // { versionCode, versionName, title, notes, apkUrl, isApk }

  // 1. Every time the user opens the app, remind them to enable notifications if not granted yet!
  useEffect(() => {
    if (!active) return undefined;
    const onNativeResult = (granted) => {
      if (granted) {
        setNotifPromptOpen(false);
        setNotifDeniedHint(false);
        sendDeviceNotification({
          title: '✅ تم تفعيل إشعارات ChatEGY!',
          body: 'هيوصلك إشعار فوري بكل رسالة جديدة وكل تحديث للتطبيق 🔔',
          tag: 'chategy-welcome-notif'
        });
      } else {
        setNotifDeniedHint(true);
      }
    };
    window.__onNativeNotifPermission = onNativeResult;

    const timer = setTimeout(() => {
      if (!isDeviceNotificationGranted()) {
        setNotifPromptOpen(true);
      } else {
        setNotifPromptOpen(false);
      }
    }, 900);
    return () => {
      clearTimeout(timer);
      if (window.__onNativeNotifPermission === onNativeResult) {
        delete window.__onNativeNotifPermission;
      }
    };
  }, [active]);

  // 2. Check /version.json on every app open (and on resume) for new updates!
  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;

    const checkUpdate = async () => {
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        const data = await r.json().catch(() => null);
        if (!data || !data.versionCode || cancelled) return;

        const remoteCode = Number(data.versionCode) || 0;
        const inApk = isAndroidApk();

        if (inApk) {
          let localCode = 1;
          try {
            if (window.ChatEGYNative && typeof window.ChatEGYNative.getAppVersionCode === 'function') {
              localCode = Number(window.ChatEGYNative.getAppVersionCode()) || 1;
            }
          } catch {
            localCode = 1;
          }
          if (remoteCode > localCode) {
            setUpdateInfo({ ...data, isApk: true });
            sendDeviceNotification({
              title: data.title || '🚀 نزل تحديث جديد لـ ChatEGY!',
              body: `الإصدار ${data.versionName || ''} متاح الآن — اضغط حدّث الآن لتنزيل التحديث!`,
              tag: `chategy-update-${remoteCode}`
            });
          } else {
            // User is already on the latest version -> hide update banner completely!
            setUpdateInfo(null);
          }
        } else {
          const seenCode = Number(localStorage.getItem(WEB_SEEN_VER_KEY) || '0');
          if (seenCode > 0 && remoteCode > seenCode) {
            setUpdateInfo({ ...data, isApk: false });
            sendDeviceNotification({
              title: data.title || '🚀 نزل تحديث جديد لـ ChatEGY!',
              body: data.notes || 'اضغط حدّث الآن للحصول على أحدث المميزات!',
              tag: `chategy-update-${remoteCode}`
            });
          } else {
            if (seenCode === 0) {
              localStorage.setItem(WEB_SEEN_VER_KEY, String(remoteCode));
            }
            setUpdateInfo(null);
          }
        }
      } catch {
        // ignore network errors
      }
    };

    checkUpdate();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkUpdate();
        if (isDeviceNotificationGranted()) {
          setNotifPromptOpen(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);

  const handleEnableNotifs = async () => {
    const granted = await requestDeviceNotificationNow();
    if (!isAndroidApk()) {
      if (granted && isDeviceNotificationGranted()) {
        setNotifPromptOpen(false);
        setNotifDeniedHint(false);
      } else {
        setNotifDeniedHint(true);
      }
    }
  };

  const handleInstallUpdate = () => {
    if (!updateInfo) return;
    const info = updateInfo;
    setUpdateInfo(null);
    if (info.isApk) {
      const target =
        info.apkUrl ||
        `https://raw.githubusercontent.com/kapokarem13/chategy/main/public/ChatEGY.apk?v=${info.versionCode || 11}`;
      window.location.href = target;
    } else {
      try {
        localStorage.setItem(WEB_SEEN_VER_KEY, String(info.versionCode || 13));
      } catch {
        // ignore
      }
      if ('caches' in window) {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => {
          window.location.reload();
        });
      } else {
        window.location.reload();
      }
    }
  };

  // Prioritize Update Modal first if an update is available, otherwise show Notification Enable prompt
  if (updateInfo) {
    return (
      <div
        className="chategy-prompt-backdrop"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          background: 'rgba(3, 5, 18, 0.78)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 370,
            borderRadius: 22,
            padding: 20,
            background: 'linear-gradient(160deg, #13103a 0%, #090b22 100%)',
            border: '1.5px solid rgba(56, 189, 248, 0.65)',
            boxShadow: '0 0 38px rgba(56, 189, 248, 0.35), 0 0 70px rgba(168, 85, 247, 0.25)',
            color: '#fff',
            textAlign: 'center',
            position: 'relative'
          }}
        >
          <button
            type="button"
            onClick={() => setUpdateInfo(null)}
            aria-label="إغلاق"
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              width: 30,
              height: 30,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.08)',
              color: '#cbd5e1',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={15} />
          </button>

          <div
            style={{
              width: 58,
              height: 58,
              margin: '0 auto 12px',
              borderRadius: 18,
              background: 'linear-gradient(135deg, #06b6d4, #7c3aed)',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 0 24px rgba(6, 182, 212, 0.55)'
            }}
          >
            <Sparkles size={28} color="#fff" />
          </div>

          <h3 style={{ margin: '0 0 6px', fontSize: '1.12rem', fontWeight: 900 }}>
            {updateInfo.title || 'نزل تحديث جديد لـ ChatEGY 🚀'}
          </h3>
          {updateInfo.versionName && (
            <div style={{ fontSize: '0.78rem', color: '#7dd3fc', fontWeight: 800, marginBottom: 8 }}>
              الإصدار الجديد v{updateInfo.versionName}
            </div>
          )}
          <p style={{ margin: '0 0 16px', fontSize: '0.84rem', color: '#cbd5e1', lineHeight: 1.55 }}>
            {updateInfo.notes || 'في مميزات وتحسينات جديدة نزلت دلوقتي — حدّث التطبيق عشان توصلك فوراً!'}
          </p>

          <button
            type="button"
            onClick={handleInstallUpdate}
            style={{
              width: '100%',
              padding: '12px 16px',
              borderRadius: 14,
              border: 0,
              background: 'linear-gradient(90deg, #06b6d4, #7c3aed)',
              color: '#fff',
              fontFamily: 'inherit',
              fontSize: '0.94rem',
              fontWeight: 900,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 0 22px rgba(6, 182, 212, 0.45)'
            }}
          >
            {updateInfo.isApk ? <Download size={18} /> : <RefreshCw size={18} />}
            <span>حدّث الآن 🚀</span>
          </button>

          <button
            type="button"
            onClick={() => setUpdateInfo(null)}
            style={{
              marginTop: 10,
              background: 'transparent',
              border: 0,
              color: '#94a3b8',
              fontFamily: 'inherit',
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            لاحقاً
          </button>
        </div>
      </div>
    );
  }

  if (notifPromptOpen) {
    return (
      <div
        className="chategy-prompt-backdrop"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9998,
          background: 'rgba(3, 5, 18, 0.72)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 360,
            borderRadius: 22,
            padding: 20,
            background: 'linear-gradient(160deg, #160e38 0%, #090b22 100%)',
            border: '1.5px solid rgba(168, 85, 247, 0.65)',
            boxShadow: '0 0 36px rgba(168, 85, 247, 0.35)',
            color: '#fff',
            textAlign: 'center',
            position: 'relative'
          }}
        >
          <button
            type="button"
            onClick={() => setNotifPromptOpen(false)}
            aria-label="إغلاق"
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              width: 30,
              height: 30,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.08)',
              color: '#cbd5e1',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={15} />
          </button>

          <div
            style={{
              width: 56,
              height: 56,
              margin: '0 auto 12px',
              borderRadius: 18,
              background: 'linear-gradient(135deg, #a855f7, #ec4899)',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 0 24px rgba(168, 85, 247, 0.55)'
            }}
          >
            <Bell size={27} color="#fff" />
          </div>

          <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem', fontWeight: 900 }}>
            فعّل الإشعارات دلوقتي 🔔
          </h3>
          <p style={{ margin: '0 0 14px', fontSize: '0.83rem', color: '#cbd5e1', lineHeight: 1.55 }}>
            عشان يوصلك إشعار فوري بكل رسالة جديدة من صحابك والشات العام والمتاجر، ويظهرلك رقم الإشعارات على أيقونة التطبيق وكل تحديث جديد!
          </p>

          <button
            type="button"
            onClick={handleEnableNotifs}
            style={{
              width: '100%',
              padding: '12px 16px',
              borderRadius: 14,
              border: 0,
              background: 'linear-gradient(90deg, #9333ea, #ec4899)',
              color: '#fff',
              fontFamily: 'inherit',
              fontSize: '0.92rem',
              fontWeight: 900,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 0 22px rgba(168, 85, 247, 0.45)'
            }}
          >
            <Bell size={17} />
            <span>تفعيل الإشعارات الآن 🔔</span>
          </button>

          {notifDeniedHint && (
            <div style={{ marginTop: 10, fontSize: '0.76rem', color: '#fde68a', lineHeight: 1.45 }}>
              {isAndroidApk() ? (
                <button
                  type="button"
                  onClick={() => openAndroidNotificationSettings()}
                  style={{
                    marginTop: 4,
                    padding: '6px 12px',
                    borderRadius: 10,
                    border: '1px solid rgba(250,204,21,0.55)',
                    background: 'rgba(250,204,21,0.14)',
                    color: '#fef08a',
                    fontFamily: 'inherit',
                    fontWeight: 800,
                    fontSize: '0.78rem',
                    cursor: 'pointer'
                  }}
                >
                  افتح إعدادات إشعارات التطبيق ⚙️
                </button>
              ) : (
                'اضغط على علامة القفل 🔒 جنب رابط الموقع فوق واسمح بالإشعارات (Allow Notifications).'
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setNotifPromptOpen(false)}
            style={{
              marginTop: 10,
              background: 'transparent',
              border: 0,
              color: '#94a3b8',
              fontFamily: 'inherit',
              fontSize: '0.78rem',
              cursor: 'pointer'
            }}
          >
            ليس الآن
          </button>
        </div>
      </div>
    );
  }

  return null;
}
