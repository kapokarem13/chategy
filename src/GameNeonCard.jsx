import React from 'react';
import { ChevronRight, Crown, Tag, Trophy } from 'lucide-react';

/**
 * Exact glossy game emblems matching the Cyber Neon mockup icons
 * (Valorant V, Roblox tilted square, Apex A, Among Us crewmate, CS2/COD tactical silhouettes,
 *  WWE W, Pickaxe, Lightning, Flame, Soccer ball, Rocket, Sports car, Swords, Star, Crown, PUBG helmet)
 */
export function GameVectorEmblem({ gameKey }) {
  switch (gameKey) {
    case 'fortnite':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <linearGradient id="fn-bolt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M27 4L10 27h12l-3 17 19-25H26l1-15z" fill="url(#fn-bolt)" stroke="#fff7ed" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'freefire':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <linearGradient id="ff-fire" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <path d="M25 4c2 8-5 11-5 17 0 3 2 5 4 5 3 0 5-3 4-8 6 4 10 10 10 16 0 7-6 12-14 12S10 41 10 33c0-8 6-14 9-19 2-3 4-6 6-10z" fill="url(#ff-fire)" />
          <path d="M24 28c-3 2-5 5-5 8 0 3 2.5 5.5 5.5 5.5S30 39 30 36c0-4-3-6-6-8z" fill="#fef9c3" />
        </svg>
      );
    case 'fifa':
    case 'efootball':
    case 'pes':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <radialGradient id="ball-g" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="75%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </radialGradient>
          </defs>
          <circle cx="24" cy="24" r="19" fill="url(#ball-g)" stroke="#f8fafc" strokeWidth="1.5" />
          <polygon points="24,14 31,19 28,28 20,28 17,19" fill="#0f172a" />
          <path d="M24 5v9M31 19l9-3M28 28l6 9M20 28l-6 9M17 19l-9-3" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'gta5':
      return (
        <svg viewBox="0 0 56 36" className="cnc-svg-icon wide" aria-hidden="true">
          <defs>
            <linearGradient id="gta-car" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff4d4d" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
          </defs>
          <path d="M6 23l4-9c1.5-3 4.5-5 8-5h17c3.5 0 6.5 2 8.5 5l5.5 4c2 1 3 3 3 5v4H4v-4h2z" fill="url(#gta-car)" stroke="#fecaca" strokeWidth="1.3" />
          <path d="M14 14h11l-2-4h-6zM27 14h11l-4-4h-7z" fill="#bae6fd" opacity="0.9" />
          <circle cx="15" cy="27" r="5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
          <circle cx="42" cy="27" r="5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        </svg>
      );
    case 'needforspeed':
      return (
        <svg viewBox="0 0 58 34" className="cnc-svg-icon wide" aria-hidden="true">
          <defs>
            <linearGradient id="nfs-car" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff1e56" />
              <stop offset="100%" stopColor="#9f1239" />
            </linearGradient>
          </defs>
          <path d="M3 22l9-3 10-7h15l9 5 8 2c2 1 2 4 0 5H4c-2 0-2-2-1-2z" fill="url(#nfs-car)" stroke="#fda4af" strokeWidth="1.2" />
          <path d="M22 14h14l6 4H17z" fill="#1e1b4b" />
          <circle cx="15" cy="24" r="4.6" fill="#090b1d" stroke="#f8fafc" strokeWidth="1.8" />
          <circle cx="44" cy="24" r="4.6" fill="#090b1d" stroke="#f8fafc" strokeWidth="1.8" />
        </svg>
      );
    case 'minecraft':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M12 36L31 17" stroke="#92400e" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M17 9c9-2 17 2 22 10l-5 3c-3-6-9-9-16-8l-1-5z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M39 9c-8 1-16 6-22 14l8 8c8-6 13-14 14-22z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.4" />
          <path d="M39 9c-4 .5-8 2.2-11 4.8l6.2 6.2C36.8 17 38.5 13 39 9z" fill="#ef4444" />
          <circle cx="29" cy="19" r="3.4" fill="#38bdf8" stroke="#1e3a8a" strokeWidth="1.5" />
          <path d="M17 23l-7 2 5 5zM25 31l-2 7-5-5z" fill="#ef4444" />
          <path d="M14 34c-4 1-6 4-7 7 3-1 6-3 7-7z" fill="#facc15" />
        </svg>
      );
    case 'valorant':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M7 11l16 26h9L14 11H7z" fill="#ff4655" stroke="#ffe4e6" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M41 11L29 29h-9l14-18h7z" fill="#ff4655" stroke="#ffe4e6" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'roblox':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <g transform="rotate(14 24 24)">
            <rect x="10" y="10" width="28" height="28" rx="4" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.6" />
            <rect x="20" y="20" width="8" height="8" rx="1" fill="#881337" />
          </g>
        </svg>
      );
    case 'cod':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <circle cx="24" cy="14" r="6.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.6" />
          <path d="M18 12h12c0-4-2.5-6.5-6-6.5S18 8 18 12z" fill="#334155" />
          <path d="M13 39c1-9 5-14 11-14s10 5 11 14H13z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
          <path d="M27 25l12-4 1.5 3.5-12 4z" fill="#e2e8f0" />
        </svg>
      );
    case 'cs2':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <circle cx="22" cy="12" r="5" fill="#fef3c7" />
          <path d="M14 22l8-4 8 3 9-2v4l-9 2-3 15h-4l-1-10-4 10h-4l3-15z" fill="#fef3c7" />
        </svg>
      );
    case 'amongus':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <rect x="9" y="18" width="7" height="15" rx="3.5" fill="#b91c1c" stroke="#1e293b" strokeWidth="2" />
          <path d="M16 16c0-6 4.5-10 10-10s10 4 10 10v22c0 2.5-2 4-4.5 4S27 40 27 37v-3h-2v3c0 3-2 5-4.5 5S16 40.5 16 38V16z" fill="#ef4444" stroke="#1e293b" strokeWidth="2" />
          <rect x="23" y="13" width="15" height="9" rx="4.5" fill="#7dd3fc" stroke="#1e293b" strokeWidth="2" />
          <ellipse cx="32" cy="16" rx="4" ry="1.6" fill="#e0f2fe" />
        </svg>
      );
    case 'lol':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M10 10l24 24M38 10L14 34" stroke="#e2e8f0" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M10 10l7 2-5 5-2-7zM38 10l-7 2 5 5 2-7z" fill="#f8fafc" />
          <path d="M10 38l8-8M38 38l-8-8" stroke="#facc15" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'apex':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M24 6L8 38h8l8-15 8 15h8L24 6z" fill="#f8fafc" stroke="#fecaca" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M17 34l7-11 7 11-7-3-7 3z" fill="#ef4444" />
        </svg>
      );
    case 'brawlstars':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <linearGradient id="bs-star" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M24 5l5.8 11.8L43 18.7l-9.5 9.2 2.2 13.1L24 34.8 12.3 41l2.2-13.1L5 18.7l13.2-1.9L24 5z" fill="url(#bs-star)" stroke="#fef9c3" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'clashroyale':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <linearGradient id="cr-crown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#eab308" />
            </linearGradient>
          </defs>
          <path d="M7 35L10 15l9 8 5-12 5 12 9-8 3 20H7z" fill="url(#cr-crown)" stroke="#fef9c3" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="9" y="36" width="30" height="4.5" rx="2" fill="#f59e0b" />
        </svg>
      );
    case 'wwe':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M7 12l8 22 9-14 9 14 8-22h-6l-4 12-7-10-7 10-4-12H7z" fill="#f8fafc" />
          <path d="M10 38h28" stroke="#fb7185" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'pubg':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <path d="M12 24c0-9 5.5-15 12-15s12 6 12 15v10c0 3-2.5 5-5.5 5h-13C14.5 39 12 37 12 34V24z" fill="#334155" stroke="#fde047" strokeWidth="2" />
          <rect x="16" y="21" width="16" height="6" rx="2" fill="#0f172a" stroke="#facc15" strokeWidth="1.5" />
          <path d="M18 24h12" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'rank':
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <defs>
            <linearGradient id="rk-cup" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M14 9h20v11c0 6-4.5 10-10 10s-10-4-10-10V9z" fill="url(#rk-cup)" stroke="#fef9c3" strokeWidth="1.5" />
          <path d="M14 12H8c0 6 2.5 9 6 10M34 12h6c0 6-2.5 9-6 10" fill="none" stroke="#fde047" strokeWidth="2.4" />
          <path d="M24 30v7M17 39h14" stroke="#facc15" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className="cnc-svg-icon" aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#a855f7" stroke="#f3e8ff" strokeWidth="2" />
        </svg>
      );
  }
}

export function CyberSectionDivider({ icon, text }) {
  return (
    <div className="cnc-section-divider" role="heading" aria-level={3}>
      <span className="cnc-divider-line" />
      <div className="cnc-divider-pill">
        {icon}
        <span>{text}</span>
      </div>
      <span className="cnc-divider-line" />
    </div>
  );
}

export function CyberCrownFooter() {
  return (
    <div className="cnc-footer-crown" aria-hidden="true">
      <span className="cnc-footer-wing left" />
      <div className="cnc-footer-gem">
        <Crown size={24} color="#fde047" fill="#facc15" />
      </div>
      <span className="cnc-footer-wing right" />
    </div>
  );
}

/**
 * Shared Cyber Neon 3-column card matching photo-20270102-173139-izo7kv.png exactly:
 * - Glossy neon gradient + bright colored border glow
 * - Subtle cyber action silhouette overlay on left side
 * - Top-center glowing vector emblem
 * - Right-aligned bold Arabic title & subtitle
 * - Left-aligned circular white-ring chevron button (>)
 */
export default function GameNeonCard({
  gameKey,
  title,
  sub,
  bg,
  accent,
  badgeText = '',
  unreadLabel = '',
  showOnlineDot = false,
  onClick
}) {
  return (
    <button
      type="button"
      className="cnc-card"
      style={{
        background: bg,
        borderColor: `${accent}cc`,
        boxShadow: `0 6px 20px rgba(0, 0, 0, 0.55), inset 0 1px 14px ${accent}55, 0 0 16px ${accent}40`
      }}
      onClick={onClick}
    >
      {/* Glossy top sheen & subtle cyber character silhouette layer */}
      <span className="cnc-card-sheen" aria-hidden="true" />
      <svg className="cnc-card-silhouette" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="34" cy="38" r="14" fill="currentColor" opacity="0.2" />
        <path d="M12 115c3-30 14-48 28-52 12 4 21 20 26 52H12z" fill="currentColor" opacity="0.22" />
        <path d="M46 66l28-14 6 9-28 16z" fill="currentColor" opacity="0.16" />
      </svg>

      {/* Unread notification badge OR live green dot */}
      {unreadLabel ? (
        <span className="cnc-unread-badge">{unreadLabel}</span>
      ) : showOnlineDot ? (
        <span className="cnc-online-dot" />
      ) : null}

      {/* Optional top pill for Rank / Buy-Sell */}
      {badgeText && (
        <span className="cnc-tag-pill" style={{ borderColor: `${accent}bb` }}>
          {badgeText === 'تصنيف' ? <Trophy size={9} /> : <Tag size={9} />}
          <span>{badgeText}</span>
        </span>
      )}

      {/* Top-center glowing emblem */}
      <div className="cnc-emblem-wrap">
        <GameVectorEmblem gameKey={gameKey} />
      </div>

      {/* Bottom row: Right-aligned Arabic title/subtitle + Left circular chevron */}
      <div className="cnc-card-body">
        <div className="cnc-card-texts">
          <strong>{title}</strong>
          <span>{sub}</span>
        </div>
        <span className="cnc-chevron-circle" aria-hidden="true">
          <ChevronRight size={13} />
        </span>
      </div>
    </button>
  );
}
