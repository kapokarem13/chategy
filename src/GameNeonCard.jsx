import React from 'react';
import { ChevronRight, Crown, Tag, Trophy } from 'lucide-react';
import { GameStudioIcon } from './GameIcons.jsx';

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

function CardBackdropArt({ gameKey }) {
  if (['fifa', 'efootball', 'pes_buy', 'pes_rank'].includes(gameKey)) {
    return (
      <svg className="cnc-card-silhouette" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="32" cy="74" r="34" fill="none" stroke="currentColor" strokeWidth="6" opacity="0.22" />
        <line x1="0" y1="74" x2="90" y2="74" stroke="currentColor" strokeWidth="5" opacity="0.18" />
        <circle cx="32" cy="74" r="9" fill="currentColor" opacity="0.2" />
      </svg>
    );
  }
  if (['gta5', 'needforspeed', 'rocket'].includes(gameKey)) {
    return (
      <svg className="cnc-card-silhouette" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M-8 106L68 48M4 118L84 58M22 124L98 68" stroke="currentColor" strokeWidth="8" strokeLinecap="round" opacity="0.2" />
      </svg>
    );
  }
  if (['minecraft', 'roblox'].includes(gameKey)) {
    return (
      <svg className="cnc-card-silhouette" viewBox="0 0 120 120" aria-hidden="true">
        <rect x="8" y="42" width="24" height="24" rx="3" fill="currentColor" opacity="0.2" />
        <rect x="36" y="62" width="28" height="28" rx="3" fill="currentColor" opacity="0.22" />
        <rect x="10" y="76" width="22" height="22" rx="3" fill="currentColor" opacity="0.18" />
      </svg>
    );
  }
  return (
    <svg className="cnc-card-silhouette" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="34" cy="40" r="14" fill="currentColor" opacity="0.2" />
      <path d="M10 116c4-31 15-48 29-52 12 4 21 20 26 52H10z" fill="currentColor" opacity="0.22" />
      <path d="M46 66l28-14 6 9-28 16z" fill="currentColor" opacity="0.16" />
    </svg>
  );
}

/**
 * Shared Cyber Neon 3-column card used identically in BOTH StoresHubPanel & GamingHubPanel:
 * - Glossy neon gradient + bright colored border glow
 * - Subtle themed backdrop silhouette
 * - Top-center unified AAA GameStudioIcon inside a high-contrast frosted halo stage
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
      <span className="cnc-card-sheen" aria-hidden="true" />
      <CardBackdropArt gameKey={gameKey} />

      {unreadLabel ? (
        <span className="cnc-unread-badge">{unreadLabel}</span>
      ) : showOnlineDot ? (
        <span className="cnc-online-dot" />
      ) : null}

      {badgeText && (
        <span className="cnc-tag-pill" style={{ borderColor: `${accent}bb` }}>
          {badgeText === 'تصنيف' ? <Trophy size={9} /> : <Tag size={9} />}
          <span>{badgeText}</span>
        </span>
      )}

      {/* Centered upper game icon inside unified high-contrast stage */}
      <div className="cnc-emblem-wrap">
        <div
          className="cnc-icon-stage"
          style={{
            borderColor: `${accent}88`,
            boxShadow: `0 4px 14px rgba(0, 0, 0, 0.5), 0 0 16px ${accent}55`
          }}
        >
          <GameStudioIcon gameKey={gameKey} />
        </div>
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
