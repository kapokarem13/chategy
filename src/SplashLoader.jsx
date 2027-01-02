import React, { useEffect, useRef, useState } from 'react';

/**
 * Full-screen Egyptian Cyber Neon Splash Loader (Pyramids + Moon + ChatEGY + Eye of Horus).
 * Strictly monotonic 0% -> 100% (never resets or repeats!) and enters the app right at 100%.
 */
export default function SplashLoader({ authReady, onComplete }) {
  const [percent, setPercent] = useState(0);
  const [fading, setFading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);

  const authReadyRef = useRef(authReady);
  authReadyRef.current = authReady;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const progressRef = useRef(0);
  const doneRef = useRef(false);

  useEffect(() => {
    const slowTimer = setTimeout(() => setSlowHint(true), 8500);
    return () => clearTimeout(slowTimer);
  }, []);

  useEffect(() => {
    let raf = null;
    let last = performance.now();

    const tick = (now) => {
      if (doneRef.current) return;
      const dt = Math.min(60, now - last);
      last = now;

      const isReady = Boolean(authReadyRef.current);
      const targetCap = isReady ? 100 : 96;
      if (progressRef.current < targetCap) {
        const cur = progressRef.current;
        const speed = cur < 60 ? 0.07 : cur < 88 ? 0.045 : 0.032;
        progressRef.current = Math.min(targetCap, cur + dt * speed);
        const nextInt = Math.floor(progressRef.current);
        setPercent((prev) => (nextInt > prev ? nextInt : prev));
      }

      if (progressRef.current >= 100 && isReady) {
        doneRef.current = true;
        setPercent(100);
        setTimeout(() => {
          setFading(true);
          setTimeout(() => onCompleteRef.current?.(), 240);
        }, 160);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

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

        {/* Center Live Loading Text + Monotonic 0% -> 100% Gold-Bordered Neon Bar */}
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
