import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coins, Play, Sparkles, Tv, X } from 'lucide-react';

const AD_DURATION_SEC = 15;

export default function RewardAdModal({ buildApiHeaders, onRewardClaimed, onClose }) {
  const [stage, setStage] = useState('ready'); // ready | watching | claiming | done | error
  const [secondsLeft, setSecondsLeft] = useState(AD_DURATION_SEC);
  const [message, setMessage] = useState('');
  const claimedRef = useRef(false);

  const customVideoUrl = import.meta.env.VITE_REWARDED_AD_VIDEO_URL || '';
  const customIframeUrl =
    import.meta.env.VITE_REWARDED_AD_IFRAME_URL ||
    'https://arwf.org/4/437960967760d47d438a2014021143ad';

  const claimRewardOnServer = async () => {
    if (claimedRef.current) return;
    claimedRef.current = true;
    setStage('claiming');
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/reward-ad', {
        method: 'POST',
        headers,
        body: JSON.stringify({ completed: true })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setStage('error');
        setMessage(data?.error || 'تعذر إضافة الـ 10 كريدت دلوقتي، جرب بعد شوية.');
        return;
      }
      setStage('done');
      setMessage(data?.message || 'مبروك! اتضافلك +10 كريدت مجاناً على رصيدك 🎉');
      onRewardClaimed?.(data?.quota);
    } catch {
      setStage('error');
      setMessage('حصل خطأ في الاتصال أثناء إضافة الكريدت.');
    }
  };

  // Support native Android APK / AdMob JS bridge if injected by wrapper
  const startWatching = () => {
    claimedRef.current = false;
    setMessage('');

    if (typeof window !== 'undefined' && typeof window.ChatEgyAds?.showRewardedAd === 'function') {
      setStage('watching');
      window.ChatEgyAds.showRewardedAd({
        onRewarded: () => claimRewardOnServer(),
        onError: () => {
          setStage('error');
          setMessage('تعذر تحميل الإعلان دلوقتي، جرب تاني بعد لحظات.');
        }
      });
      return;
    }

    setSecondsLeft(AD_DURATION_SEC);
    setStage('watching');
  };

  useEffect(() => {
    if (stage !== 'watching') return;
    if (typeof window !== 'undefined' && typeof window.ChatEgyAds?.showRewardedAd === 'function') {
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          claimRewardOnServer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [stage]);

  const progressPct = Math.round(((AD_DURATION_SEC - secondsLeft) / AD_DURATION_SEC) * 100);

  return (
    <div className="modal-backdrop" onClick={stage === 'watching' ? undefined : onClose}>
      <div className="modal reward-ad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pricing-head">
          <div className="pricing-title">
            <Tv size={20} color="#67e8f9" />
            <h3>شاهد فيديو واكسب +10 كريدت</h3>
          </div>
          {stage !== 'watching' && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
              <X size={18} />
            </button>
          )}
        </div>

        {stage === 'ready' && (
          <div className="reward-stage">
            <div className="reward-badge-big">
              <Coins size={28} />
              <span>+10 كريدت مجاناً</span>
            </div>
            <p style={{ textAlign: 'center' }}>
              شاهد فيديو إعلاني قصير ({AD_DURATION_SEC} ثانية) عشان ينزلك <strong>10 كريدت فورية</strong> تقدر تستخدمها في الشات أو الصور أو الألعاب!
            </p>
            <button type="button" className="btn-primary" onClick={startWatching}>
              <Play size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
              ابدأ مشاهدة الفيديو الآن (+10 كريدت)
            </button>
          </div>
        )}

        {stage === 'watching' && (
          <div className="reward-stage">
            <div className="reward-video-box">
              {customVideoUrl ? (
                <video
                  src={customVideoUrl}
                  autoPlay
                  playsInline
                  muted={false}
                  className="reward-video-el"
                />
              ) : customIframeUrl ? (
                <iframe
                  src={customIframeUrl}
                  title="إعلان مكافأة شات إيجي"
                  className="reward-video-el"
                  allow="autoplay"
                />
              ) : (
                <div className="reward-ad-placeholder">
                  <div className="reward-ad-pill">إعلان مكافأة • ChatEGY Ads</div>
                  <Sparkles size={34} color="#67e8f9" />
                  <strong>مساحة إعلان الفيديو (جاهزة لربط AdMob / Adsterra / Monetag)</strong>
                  <span>اتفرج لحد نهاية العداد عشان تستلم الـ 10 كريدت تلقائياً</span>
                </div>
              )}
            </div>

            <div className="reward-progress-wrap">
              {customIframeUrl && !customVideoUrl && (
                <a
                  href={customIframeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    textAlign: 'center',
                    fontSize: '0.78rem',
                    color: '#67e8f9',
                    textDecoration: 'underline',
                    marginBottom: 4
                  }}
                >
                  🔗 لو الإعلان مظهَرش جوه المربع، اضغط هنا لفتحه
                </a>
              )}
              <div className="reward-progress-bar">
                <div className="reward-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div className="reward-timer-text">
                باقي <strong>{secondsLeft}</strong> ثانية لاستلام +10 كريدت (لا تغلق النافذة)
              </div>
            </div>
          </div>
        )}

        {stage === 'claiming' && (
          <div className="reward-stage">
            <p style={{ textAlign: 'center', color: '#67e8f9', fontWeight: 700 }}>
              جاري إضافة +10 كريدت لحسابك...
            </p>
          </div>
        )}

        {stage === 'done' && (
          <div className="reward-stage">
            <CheckCircle2 size={46} color="#34d399" />
            <p style={{ textAlign: 'center', color: '#a7f3d0', fontWeight: 700 }}>{message}</p>
            <div className="modal-actions" style={{ width: '100%' }}>
              <button type="button" className="btn-secondary" onClick={startWatching}>
                شاهد فيديو تاني (+10)
              </button>
              <button type="button" className="btn-primary" onClick={onClose}>
                رجوع للشات
              </button>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="reward-stage">
            <p style={{ textAlign: 'center', color: '#fecdd3', fontWeight: 700 }}>{message}</p>
            <button type="button" className="btn-secondary" onClick={onClose}>
              إغلاق
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
