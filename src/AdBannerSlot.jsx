import React, { useEffect, useState } from 'react';

export default function AdBannerSlot({ slotKey = 'home', height = 115, style = {} }) {
  const [adFree, setAdFree] = useState(() =>
    typeof window !== 'undefined' ? Boolean(window.__chategyAdFree) : false
  );

  useEffect(() => {
    const sync = () => setAdFree(Boolean(window.__chategyAdFree));
    window.addEventListener('chategy-plan-updated', sync);
    sync();
    return () => window.removeEventListener('chategy-plan-updated', sync);
  }, []);

  if (adFree) return null;

  return (
    <div
      className="chategy-ad-banner-card"
      style={{
        width: '100%',
        borderRadius: 16,
        overflow: 'hidden',
        background: 'rgba(9, 11, 34, 0.92)',
        border: '1px solid rgba(168, 85, 247, 0.3)',
        margin: '10px 0',
        position: 'relative',
        ...style
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: 'rgba(148, 163, 184, 0.72)',
          padding: '3px 10px 0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <span>إعلان ممول</span>
        <span>ChatEGY</span>
      </div>
      <iframe
        src={`/ad-banner.html?s=${encodeURIComponent(slotKey)}`}
        title={`Sponsor ${slotKey}`}
        loading="lazy"
        scrolling="no"
        style={{
          width: '100%',
          height,
          border: 0,
          display: 'block',
          background: '#090b22'
        }}
      />
    </div>
  );
}
