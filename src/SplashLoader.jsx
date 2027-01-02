import React, { useEffect, useState } from 'react';

/**
 * Full-screen Egyptian Cyber Neon Splash Loader (Pyramids + Moon + ChatEGY + Eye of Horus).
 * Smoothly loads 0% -> 100% and enters the app right when 100% is reached (and auth is ready).
 */
export default function SplashLoader({ authReady, onComplete }) {
  const [percent, setPercent] = useState(0);
  const [fading, setFading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);

  useEffect(() => {
    const slowTimer = setTimeout(() => setSlowHint(true), 8500);
    return () => clearTimeout(slowTimer);
  }, []);

  useEffect(() => {
    let raf = null;
    let last = performance.now();
    let current = 0;
    let done = false;

    const tick = (now) => {
      const dt = Math.min(60, now - last);
      last = now;

      const targetCap = authReady ? 100 : 94;
      if (current < targetCap) {
        const speed = current < 65 ? 0.068 : current < 90 ? 0.045 : 0.032;
        current = Math.min(targetCap, current + dt * speed);
        setPercent(Math.round(current));
      }

      if (current >= 100 && authReady && !done) {
        done = true;
        setPercent(100);
        setTimeout(() => {
          setFading(true);
          setTimeout(() => onComplete?.(), 280);
        }, 180);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [authReady, onComplete]);

  return (
    <div className={`cyber-splash-screen egypt-splash ${fading ? 'fading' : ''}`} dir="rtl">
      <div className="cyber-splash-inner egypt-splash-inner">
        {/* Top Exact Artwork: Full Moon + Giza Pyramids + Neon Ring + Crown + ChatEGY */}
        <div className="egypt-splash-top-wrap">
          <img
            src="/splash-logo-art.jpg"
            alt="ChatEGY"
            className="egypt-splash-top-img"
            loading="eager"
            decoding="sync"
          />
          <div className="egypt-splash-top-fade" />
        </div>

        {/* Center Live Loading Text + 0% -> 100% Gold-Bordered Neon Bar */}
        <div className="egypt-splash-mid">
          <h2>جاري التحميل...</h2>
          <p className="egypt-splash-sub">
            مع <strong>ChatEGY</strong> .. عالم أوسع من مجرد دردشة
          </p>

          <div
            className="cyber-splash-bar-wrap egypt-bar-wrap"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="cyber-splash-bar-track">
              <div className="cyber-splash-bar-fill egypt-striped-fill" style={{ width: `${percent}%` }}>
                <span className="cyber-splash-bar-spark" />
              </div>
              <span className="cyber-splash-bar-pct">{percent}%</span>
            </div>
          </div>

          {slowHint && !authReady && (
            <button
              type="button"
              className="cyber-splash-retry"
              onClick={() => window.location.reload()}
            >
              النت ضعيف؟ اضغط لإعادة المحاولة 🔄
            </button>
          )}
        </div>

        {/* Bottom Exact Artwork: Golden Winged Eye of Horus + Karnak Columns on the Nile */}
        <div className="egypt-splash-bot-wrap">
          <div className="egypt-splash-bot-fade" />
          <img
            src="/splash-bottom-art.jpg"
            alt=""
            className="egypt-splash-bot-img"
            loading="eager"
            decoding="sync"
          />
        </div>
      </div>
    </div>
  );
}
