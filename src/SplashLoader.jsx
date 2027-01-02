import React, { useEffect, useState } from 'react';
import { Crown, Film, Gamepad2, MessageSquare, Users } from 'lucide-react';

/**
 * Full-screen Cyber Neon Splash Loader matching ChatEGY branding.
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

      // Smoothly progress toward 100%; if auth isn't ready yet, pause gently around 94%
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
    <div className={`cyber-splash-screen ${fading ? 'fading' : ''}`} dir="rtl">
      <div className="cyber-splash-inner">
        {/* Exact Pyramids + Cairo Tower + Gold Crown + ChatEGY 3D Pedestal Art */}
        <div className="cyber-splash-art-wrap">
          <img
            src="/splash-logo-art.jpg"
            alt="ChatEGY"
            className="cyber-splash-art"
            loading="eager"
            decoding="sync"
          />
          <div className="cyber-splash-art-fade" />
        </div>

        {/* Loading Heading + Tagline */}
        <div className="cyber-splash-status">
          <h2>جاري التحميل...</h2>
          <div className="cyber-splash-en">
            <span className="cs-line" />
            <span>CHATEGY • MORE THAN A CHAT</span>
            <span className="cs-line" />
          </div>
        </div>

        {/* Glowing Purple-Gold Progress Bar (0% -> 100%) */}
        <div className="cyber-splash-bar-wrap" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="cyber-splash-bar-track">
            <div className="cyber-splash-bar-fill" style={{ width: `${percent}%` }}>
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

        {/* 5 Neon Feature Icons Strip */}
        <div className="cyber-splash-icons" aria-hidden="true">
          <MessageSquare size={20} />
          <span className="cs-sep" />
          <Gamepad2 size={21} />
          <span className="cs-sep" />
          <Film size={20} />
          <span className="cs-sep" />
          <Users size={20} />
          <span className="cs-sep" />
          <Crown size={20} />
        </div>

        {/* Footer Tagline */}
        <div className="cyber-splash-footer">
          مع <strong>ChatEGY</strong> .. عالم أوسع من مجرد دردشة
        </div>
      </div>
    </div>
  );
}
