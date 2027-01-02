import React from 'react';

/**
 * Unified AAA-style Gaming Marketplace Icon Library for ChatEGY.
 * Single source of truth used by BOTH GamingHubPanel & StoresHubPanel.
 * Every game has a 100% unique, colorful, 3D-shaded vector emblem (zero emojis, zero duplicates).
 */
export function GameStudioIcon({ gameKey, className = 'cnc-svg-icon' }) {
  switch (gameKey) {
    // 1. FC 27 — Emerald Neon Hex Shield + Metallic Football + "27" Crest
    case 'fifa':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fc-shield" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="50%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
            <radialGradient id="fc-ball" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </radialGradient>
          </defs>
          <path d="M32 4L54 13v17c0 15-9.5 25-22 30C19.5 55 10 45 10 30V13L32 4z" fill="url(#fc-shield)" stroke="#d1fae5" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M32 9L49 16v14c0 12-7.5 20-17 24.5C22.5 50 15 42 15 30V16L32 9z" fill="#022c22" opacity="0.6" />
          <circle cx="32" cy="27" r="11.5" fill="url(#fc-ball)" stroke="#ffffff" strokeWidth="1.5" />
          <polygon points="32,21 37,24.8 35,31 29,31 27,24.8" fill="#0f172a" />
          <path d="M32 15.5V21M37 24.8l5-1.8M35 31l3.5 5M29 31l-3.5 5M27 24.8l-5-1.8" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="20" y="40" width="24" height="11" rx="5.5" fill="#047857" stroke="#a7f3d0" strokeWidth="1.4" />
          <text x="32" y="48.2" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="900" fontFamily="system-ui,sans-serif">27</text>
        </svg>
      );

    // 2. Free Fire — Blazing 3D Flame Crest + Tactical Combat Knife
    case 'freefire':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ff-outer" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
            <linearGradient id="ff-blade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
          </defs>
          <path d="M34 5c2 10-7 14-7 22 0 4 2.8 6.5 5.5 6.5 3.8 0 6.5-4 5.2-10.5C46 28 51 35 51 43c0 10-8.5 16-19 16S13 52.5 13 42c0-10 7.5-18 12-24 3-4 6-8 9-13z" fill="url(#ff-outer)" stroke="#ffedd5" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M32 34c-4.5 3-7 7-7 11.5 0 4.8 3.5 8 7.5 8s7.5-3.2 7.5-8c0-5-3.5-8.5-8-11.5z" fill="#fef9c3" opacity="0.95" />
          <path d="M34 15l4 18-3.5 4h-5L28 33l6-18z" fill="url(#ff-blade)" stroke="#7c2d12" strokeWidth="1.3" strokeLinejoin="round" />
          <rect x="27" y="36" width="10" height="3.2" rx="1.4" fill="#fbbf24" stroke="#7c2d12" strokeWidth="1" />
          <rect x="30.2" y="39" width="3.6" height="8.5" rx="1.4" fill="#1e293b" />
        </svg>
      );

    // 3. Fortnite — 3D Electric Gold Lightning Shield with Cyan Rift Glow
    case 'fortnite':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="fn-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a855f7" />
              <stop offset="55%" stopColor="#6d28d9" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <linearGradient id="fn-bolt3d" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="45%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>
          <polygon points="32,4 56,16 52,48 32,60 12,48 8,16" fill="url(#fn-bg)" stroke="#e9d5ff" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="32" cy="32" r="19" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="6 4" opacity="0.85" />
          <path d="M36 10L17 35h13l-4 19 22-28H34l2-16z" fill="url(#fn-bolt3d)" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );

    // 4. Rocket League — 3D Supersonic Rocket with Glowing Boost Ball & Flame
    case 'rocket':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="rl-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
            <linearGradient id="rl-nose" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff4d6d" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
            <linearGradient id="rl-flame" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path d="M22 42c-7 2-12 7-14 14 7-2 12-7 14-14z" fill="url(#rl-flame)" />
          <path d="M24 38l-11 3 8 8 3-11z" fill="url(#rl-nose)" stroke="#fecaca" strokeWidth="1.2" />
          <path d="M53 11c-12 1-23 8-32 20l12 12c12-9 19-20 20-32z" fill="url(#rl-body)" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M53 11c-6 .8-11.5 3.3-16 7l9 9c3.7-4.5 6.2-10 7-16z" fill="url(#rl-nose)" />
          <circle cx="38" cy="26" r="5.5" fill="#38bdf8" stroke="#1e3a8a" strokeWidth="2.2" />
          <circle cx="36.5" cy="24.5" r="1.8" fill="#e0f2fe" />
          <path d="M21 31l-9 3 6 6zM33 43l-3 9-6-6z" fill="#2563eb" stroke="#bfdbfe" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );

    // 5. Minecraft — 3D Isometric Grass Voxel Cube + Enchanted Diamond Pickaxe
    case 'minecraft':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="mc-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="100%" stopColor="#22c55e" />
            </linearGradient>
            <linearGradient id="mc-dia" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a5f3fc" />
              <stop offset="55%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          {/* 3D Isometric Grass Block */}
          <polygon points="32,12 54,23 32,34 10,23" fill="url(#mc-top)" stroke="#dcfce7" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="10,23 32,34 32,56 10,45" fill="#92400e" stroke="#451a03" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="54,23 32,34 32,56 54,45" fill="#78350f" stroke="#451a03" strokeWidth="1.4" strokeLinejoin="round" />
          {/* Grass overhang drips */}
          <polygon points="10,23 32,34 32,40 24,36 20,38 10,30" fill="#16a34a" />
          <polygon points="54,23 32,34 32,40 42,35 46,37 54,30" fill="#15803d" />
          {/* Enchanted Diamond Pickaxe floating diagonally */}
          <path d="M16 50L42 24" stroke="#b45309" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M23 11c11-2 22 3 29 14l-6 4c-4.5-8-12-12-22-11l-1-7z" fill="url(#mc-dia)" stroke="#ecfeff" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );

    // 6. GTA V Online — Glossy 3D Muscle Car + Iconic Gold "V" Emblem
    case 'gta5':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gta-paint" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff5e5e" />
              <stop offset="55%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
            <linearGradient id="gta-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {/* Gold V Crest behind */}
          <path d="M15 10h11l6 17 6-17h11L37 38H27L15 10z" fill="url(#gta-gold)" stroke="#fffbeb" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Glossy Red GT Coupe */}
          <path d="M6 42l5-10c2-3.5 5-5.5 9.5-5.5h20c4.5 0 8 2 10.5 5.5l6.5 4c2.2 1.2 3.2 3.2 3.2 5.5V47H4v-5h2z" fill="url(#gta-paint)" stroke="#fecaca" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17 32h13l-2.5-4.5h-7.5zM32 32h13.5l-4.5-4.5h-9z" fill="#bae6fd" />
          <rect x="53" y="38.5" width="5" height="2.6" rx="1.2" fill="#fef08a" />
          <circle cx="17" cy="47" r="6.2" fill="#0f172a" stroke="#f8fafc" strokeWidth="2.2" />
          <circle cx="17" cy="47" r="2.2" fill="#fbbf24" />
          <circle cx="47" cy="47" r="6.2" fill="#0f172a" stroke="#f8fafc" strokeWidth="2.2" />
          <circle cx="47" cy="47" r="2.2" fill="#fbbf24" />
        </svg>
      );

    // 7. Roblox — 3D Brushed Chrome Tilted Square with Glowing Ruby Core
    case 'roblox':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="rbx-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          <g transform="rotate(16 32 32)">
            <rect x="12" y="12" width="40" height="40" rx="6" fill="url(#rbx-metal)" stroke="#ffffff" strokeWidth="2.4" />
            <rect x="16" y="16" width="32" height="32" rx="3.5" fill="none" stroke="#cbd5e1" strokeWidth="1.4" />
            <rect x="26" y="26" width="12" height="12" rx="1.8" fill="#881337" stroke="#fb7185" strokeWidth="1.8" />
          </g>
        </svg>
      );

    // 8. Among Us — Glossy 3D Red Crewmate with Cyan Shaded Visor
    case 'amongus':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="au-suit" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff4d4d" />
              <stop offset="65%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
            <linearGradient id="au-visor" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <rect x="11" y="23" width="10" height="21" rx="5" fill="#991b1b" stroke="#0f172a" strokeWidth="2.6" />
          <path d="M20 21c0-8.5 6.2-14 14-14s14 5.5 14 14v30c0 3.5-2.8 6-6.2 6S35.5 54.5 35.5 50.5V46H32v4.5c0 4-2.8 6.5-6.2 6.5S20 54.5 20 51V21z" fill="url(#au-suit)" stroke="#0f172a" strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="30" y="16" width="21" height="13" rx="6.5" fill="url(#au-visor)" stroke="#0f172a" strokeWidth="2.5" />
          <ellipse cx="42" cy="20.5" rx="5.5" ry="2.2" fill="#ffffff" opacity="0.9" />
        </svg>
      );

    // 9. Need for Speed — Neon Hypercar with Nitrous Speed Flames & Spoiler
    case 'needforspeed':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="nfs-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff2e93" />
              <stop offset="50%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#4c0519" />
            </linearGradient>
            <linearGradient id="nfs-nitro" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          {/* Speedometer arc glow */}
          <path d="M12 24a20 20 0 0 1 40 0" fill="none" stroke="#f0abfc" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="4 4" />
          <path d="M32 24l11-9" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
          {/* Nitro trail */}
          <path d="M3 43l12-3-7 5 9 1-14 2z" fill="url(#nfs-nitro)" />
          {/* Aerodynamic Hypercar */}
          <path d="M10 42l8-3 12-10h16l10 7 6 2c2 1 2 5 0 6H12c-2 0-3-1-2-2z" fill="url(#nfs-body)" stroke="#fbcfe8" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M29 31h14l7 6H23z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
          <path d="M12 36l4-5h5" fill="none" stroke="#f472b6" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="22" cy="45" r="5.5" fill="#090b1d" stroke="#f8fafc" strokeWidth="2" />
          <circle cx="22" cy="45" r="2" fill="#38bdf8" />
          <circle cx="49" cy="45" r="5.5" fill="#090b1d" stroke="#f8fafc" strokeWidth="2" />
          <circle cx="49" cy="45" r="2" fill="#38bdf8" />
        </svg>
      );

    // 10. Clash Royale — 3D Royal Gold King's Crown with Sapphire & Ruby Gems
    case 'clashroyale':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cr-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="50%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <path d="M8 46L12 19l12 11 8-18 8 18 12-11 4 27H8z" fill="url(#cr-gold)" stroke="#fffbeb" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="12" cy="17" r="3.4" fill="#fef08a" stroke="#b45309" strokeWidth="1.2" />
          <circle cx="32" cy="10" r="4" fill="#fef08a" stroke="#b45309" strokeWidth="1.2" />
          <circle cx="52" cy="17" r="3.4" fill="#fef08a" stroke="#b45309" strokeWidth="1.2" />
          <rect x="10" y="46" width="44" height="8" rx="4" fill="#d97706" stroke="#fef08a" strokeWidth="1.8" />
          <polygon points="32,27 36,33 32,39 28,33" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.3" />
          <circle cx="20" cy="36" r="2.8" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.1" />
          <circle cx="44" cy="36" r="2.8" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.1" />
        </svg>
      );

    // 11. Brawl Stars — Iconic 3D Golden Brawl Star + Stylized Skull Emblem
    case 'brawlstars':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="bs-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="60%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>
          <path d="M32 5l8 16.5L58 24 45 36.8 48 55 32 46.2 16 55l3-18.2L6 24l18-2.5L32 5z" fill="url(#bs-gold)" stroke="#1e1b4b" strokeWidth="3" strokeLinejoin="round" />
          {/* Stylized Brawl Skull inside Star */}
          <circle cx="32" cy="32" r="10.5" fill="#1e1b4b" />
          <circle cx="28" cy="31" r="2.6" fill="#fef08a" />
          <circle cx="36" cy="31" r="2.6" fill="#fef08a" />
          <polygon points="32,34.5 34,37.5 30,37.5" fill="#fef08a" />
          <rect x="27" y="39.5" width="10" height="3" rx="1.2" fill="#facc15" />
        </svg>
      );

    // 12. League of Legends — 3D Hextech Gold Emblem + Crossed Runic Swords
    case 'lol':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="lol-blade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id="lol-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <polygon points="32,6 54,18 54,46 32,58 10,46 10,18" fill="#0f172a" stroke="url(#lol-gold)" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M16 16l30 30M48 16L18 46" stroke="url(#lol-blade)" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M14 14l10 3-7 7-3-10zM50 14l-10 3 7 7 3-10z" fill="#ffffff" />
          <path d="M16 48l10-10M48 48L38 38" stroke="url(#lol-gold)" strokeWidth="4" strokeLinecap="round" />
          <circle cx="32" cy="32" r="5.5" fill="#38bdf8" stroke="#fef08a" strokeWidth="2" />
        </svg>
      );

    // 13. PUBG Mobile (Games & Buy-Sell Store) — 3D Spetsnaz Level-3 Helmet + Crosshair
    case 'pubg':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="pubg-steel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id="pubg-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M14 31c0-13 8-22 18-22s18 9 18 22v15c0 4.5-3.5 8-8 8H22c-4.5 0-8-3.5-8-8V31z" fill="url(#pubg-steel)" stroke="url(#pubg-gold)" strokeWidth="2.6" />
          <path d="M16 28h32v14H16z" fill="#1e293b" stroke="#facc15" strokeWidth="1.6" />
          <rect x="21" y="31.5" width="22" height="6.5" rx="2.5" fill="#020617" stroke="#38bdf8" strokeWidth="1.8" />
          <path d="M25 34.7h14" stroke="#7dd3fc" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="32" cy="18" r="3" fill="#facc15" />
        </svg>
      );

    // 14. PUBG Rank Store (Unique Conqueror Gold Winged Star Crest — never duplicated!)
    case 'pubg_rank':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="prk-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <path d="M6 22l16 4 6-14h8l6 14 16-4-8 16 4 12-18 8-18-8 4-12-8-16z" fill="url(#prk-gold)" stroke="#fffbeb" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="32,19 36,28 45,29 38,35 40,44 32,39 24,44 26,35 19,29 28,28" fill="#1c1917" stroke="#fef08a" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );

    // 15. eFootball / PES Buy-Sell Store — 3D Neon Blue-Yellow eFootball Arena Emblem (distinct from FC 27!)
    case 'efootball':
    case 'pes_buy':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ef-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>
            <linearGradient id="ef-y" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#facc15" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="25" fill="url(#ef-bg)" stroke="#fde047" strokeWidth="2.8" />
          <path d="M18 32c0-8 6.2-14 14-14 5.5 0 10.2 3 12.5 7.5H27v5h19.5c.3 1.2.5 2.3.5 3.5 0 7.7-6.3 14-15 14-8 0-14-6.2-14-16z" fill="url(#ef-y)" stroke="#ffffff" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="43" cy="20" r="4.2" fill="#f43f5e" stroke="#ffffff" strokeWidth="1.4" />
        </svg>
      );

    // 16. PES Rank Store (Unique Division-1 Champion Trophy + Laurel Wreath — never duplicated!)
    case 'pes_rank':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="pesr-cup" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
          </defs>
          <path d="M18 11h28v15c0 9-6.2 15-14 15s-14-6-14-15V11z" fill="url(#pesr-cup)" stroke="#fef08a" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M18 15h-8c0 9 3.5 14 8 15M46 15h8c0 9-3.5 14-8 15" fill="none" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
          <path d="M32 41v10M21 53h22" stroke="#facc15" strokeWidth="4" strokeLinecap="round" />
          <text x="32" y="29" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900" fontFamily="system-ui,sans-serif">1</text>
        </svg>
      );

    // 17. COD / Warzone (Games Hub) — 3D Tactical Ghost Skull + NVG Goggles
    case 'cod':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cod-mask" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          <path d="M14 27c0-11 8-19 18-19s18 8 18 19v13c0 8-6 15-18 17-12-2-18-9-18-17V27z" fill="#1e293b" stroke="#cbd5e1" strokeWidth="2.2" />
          <path d="M18 30c0-8 6-14 14-14s14 6 14 14v9c0 6-5 11-14 13-9-2-14-7-14-13v-9z" fill="url(#cod-mask)" />
          <ellipse cx="25.5" cy="31" rx="4.5" ry="3.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
          <ellipse cx="38.5" cy="31" rx="4.5" ry="3.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
          <polygon points="32,35 34.5,40 29.5,40" fill="#0f172a" />
          <path d="M24 44h16M27 42v5M32 42v6M37 42v5" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 18. Valorant (Games Hub) — 3D Glossy Neon Crimson V-Wings
    case 'valorant':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="val-red" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff5b69" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
          </defs>
          <path d="M8 14l22 36h12L20 14H8z" fill="url(#val-red)" stroke="#ffe4e6" strokeWidth="2" strokeLinejoin="round" />
          <path d="M56 14L40 39H28l18-25h10z" fill="url(#val-red)" stroke="#ffe4e6" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    // 19. Counter-Strike 2 (Games Hub) — 3D Gold Crosshair Ring + Operator Silhouette
    case 'cs2':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#1c1917" stroke="#facc15" strokeWidth="2.8" />
          <path d="M32 4v8M32 52v8M4 32h8M52 32h8" stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="29" cy="18" r="5.5" fill="#fef3c7" />
          <path d="M20 29l9-4 10 3 11-2.5v4.5l-11 2.5-3.5 18h-5l-1.5-12-5 12h-5l3.5-18z" fill="#fef3c7" />
        </svg>
      );

    // 20. Apex Legends (Games Hub) — 3D Crimson & Chrome Delta 'A' Crest
    case 'apex':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="apx-chrome" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
          </defs>
          <path d="M32 7L9 53h11l12-23 12 23h11L32 7z" fill="url(#apx-chrome)" stroke="#fecaca" strokeWidth="2" strokeLinejoin="round" />
          <path d="M22 48l10-16 10 16-10-4.5L22 48z" fill="#ef4444" stroke="#ffffff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );

    // 21. WWE (Games Hub) — 3D Metallic Double-W + Crimson Championship Slash
    case 'wwe':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M7 15l10 29 12-18 3 4 3-4 12 18 10-29h-8l-5 16-9-13-3 4-3-4-9 13-5-16H7z" fill="#ffffff" stroke="#fecdd3" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M10 50l44-4" stroke="#fb7185" strokeWidth="4.8" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#a855f7" stroke="#f3e8ff" strokeWidth="2.4" />
        </svg>
      );
  }
}
