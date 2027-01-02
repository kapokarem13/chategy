import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Trophy
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';
import AdBannerSlot from './AdBannerSlot.jsx';

export const STORE_ALLOWED_EMAILS = ['kapokarem13@gmail.com'];

export function canPostInStores(user, isOwner = false) {
  if (isOwner) return true;
  if (!user || !user.emailVerified) return false;
  return STORE_ALLOWED_EMAILS.includes(String(user.email || '').trim().toLowerCase());
}

export const STORE_ROOMS = [
  // Featured Dual Stores for PES & PUBG (Rank Store + Buy/Sell Store!)
  {
    id: 'store_pes_rank',
    featuredGroup: 'pes',
    title: 'بيس استور — متجر تصنيف',
    sub: 'تصنيف وتقييم حسابات بيس / eFootball',
    emoji: '🏆',
    badge: 'تصنيف',
    bg: 'linear-gradient(155deg,#2563eb 0%,#1e3a8a 52%,#090b1d 100%)',
    accent: '#60a5fa'
  },
  {
    id: 'store_pes_buy',
    featuredGroup: 'pes',
    title: 'بيس استور — متجر بيع وشراء',
    sub: 'بيع وشراء وتبديل حسابات بيس / eFootball',
    emoji: '⚽',
    badge: 'بيع وشراء',
    bg: 'linear-gradient(155deg,#0ea5e9 0%,#1d4ed8 52%,#090b1d 100%)',
    accent: '#38bdf8'
  },
  {
    id: 'store_pubg_rank',
    featuredGroup: 'pubg',
    title: 'ببجي استور — متجر تصنيف',
    sub: 'تصنيف وتقييم حسابات ببجي موبايل',
    emoji: '🏆',
    badge: 'تصنيف',
    bg: 'linear-gradient(155deg,#f59e0b 0%,#92400e 52%,#1c1917 100%)',
    accent: '#fbbf24'
  },
  {
    id: 'store_pubg_buy',
    featuredGroup: 'pubg',
    title: 'ببجي استور — متجر بيع وشراء',
    sub: 'بيع وشراء وتبديل حسابات ببجي موبايل',
    emoji: '🪖',
    badge: 'بيع وشراء',
    bg: 'linear-gradient(155deg,#ea580c 0%,#7c2d12 52%,#18181b 100%)',
    accent: '#fb923c'
  },
  // All Other Games Stores (each with "استور" next to the game name!)
  {
    id: 'store_fortnite',
    title: 'فورتنايت استور',
    sub: 'شراء وبيع حسابات وسكنات Fortnite',
    emoji: '⚡',
    bg: 'linear-gradient(155deg,#9333ea 0%,#4c1d95 52%,#1e1b4b 100%)',
    accent: '#c084fc'
  },
  {
    id: 'store_freefire',
    title: 'فري فاير استور',
    sub: 'شراء وبيع حسابات Free Fire',
    emoji: '🔥',
    bg: 'linear-gradient(155deg,#f97316 0%,#be123c 55%,#1f1024 100%)',
    accent: '#fb923c'
  },
  {
    id: 'store_fifa',
    title: 'FC 27 استور',
    sub: 'شراء وبيع حسابات وكوينز FC 27',
    emoji: '⚽',
    bg: 'linear-gradient(155deg,#10b981 0%,#047857 52%,#064e3b 100%)',
    accent: '#34d399'
  },
  {
    id: 'store_gta5',
    title: 'قراند 5 استور',
    sub: 'شراء وبيع حسابات GTA V Online',
    emoji: '🚗',
    bg: 'linear-gradient(155deg,#f59e0b 0%,#b45309 52%,#1c1917 100%)',
    accent: '#fbbf24'
  },
  {
    id: 'store_minecraft',
    title: 'ماينكرافت استور',
    sub: 'شراء وبيع حسابات Minecraft',
    emoji: '⛏️',
    bg: 'linear-gradient(155deg,#22c55e 0%,#15803d 52%,#14532d 100%)',
    accent: '#4ade80'
  },
  {
    id: 'store_rocket',
    title: 'روكيت ليج استور',
    sub: 'شراء وبيع حسابات Rocket League',
    emoji: '🚀',
    bg: 'linear-gradient(155deg,#2563eb 0%,#1d4ed8 52%,#0f172a 100%)',
    accent: '#60a5fa'
  },
  {
    id: 'store_cod',
    title: 'كول أوف ديوتي استور',
    sub: 'شراء وبيع حسابات COD / Warzone',
    emoji: '💣',
    bg: 'linear-gradient(155deg,#64748b 0%,#334155 52%,#0f172a 100%)',
    accent: '#94a3b8'
  },
  {
    id: 'store_valorant',
    title: 'فالورانت استور',
    sub: 'شراء وبيع حسابات Valorant',
    emoji: '🎯',
    bg: 'linear-gradient(155deg,#f43f5e 0%,#9f1239 52%,#1e1b4b 100%)',
    accent: '#fb7185'
  },
  {
    id: 'store_roblox',
    title: 'روبلوكس استور',
    sub: 'شراء وبيع حسابات وروبوكس Roblox',
    emoji: '🧱',
    bg: 'linear-gradient(155deg,#ef4444 0%,#991b1b 52%,#18181b 100%)',
    accent: '#f87171'
  },
  {
    id: 'store_needforspeed',
    title: 'نيد فور سبيد استور',
    sub: 'شراء وبيع حسابات Need For Speed',
    emoji: '🏎️',
    bg: 'linear-gradient(155deg,#ec4899 0%,#7e22ce 52%,#0f172a 100%)',
    accent: '#f472b6'
  },
  {
    id: 'store_amongus',
    title: 'أمونج أص استور',
    sub: 'شراء وبيع حسابات Among Us',
    emoji: '🛸',
    bg: 'linear-gradient(155deg,#06b6d4 0%,#1d4ed8 52%,#0f172a 100%)',
    accent: '#22d3ee'
  },
  {
    id: 'store_lol',
    title: 'ليج أوف ليجندز استور',
    sub: 'شراء وبيع حسابات League of Legends',
    emoji: '⚔️',
    bg: 'linear-gradient(155deg,#0284c7 0%,#312e81 55%,#090b1d 100%)',
    accent: '#38bdf8'
  },
  {
    id: 'store_cs2',
    title: 'كاونتر سترايك استور',
    sub: 'شراء وبيع حسابات وسكنات CS2',
    emoji: '🔫',
    bg: 'linear-gradient(155deg,#d97706 0%,#1e293b 55%,#090b1d 100%)',
    accent: '#f59e0b'
  },
  {
    id: 'store_apex',
    title: 'أبيكس ليجندز استور',
    sub: 'شراء وبيع حسابات Apex Legends',
    emoji: '🦾',
    bg: 'linear-gradient(155deg,#dc2626 0%,#7f1d1d 55%,#18181b 100%)',
    accent: '#f87171'
  },
  {
    id: 'store_brawlstars',
    title: 'براول ستارز استور',
    sub: 'شراء وبيع حسابات Brawl Stars',
    emoji: '⭐',
    bg: 'linear-gradient(155deg,#facc15 0%,#9333ea 58%,#1e1b4b 100%)',
    accent: '#fde047'
  },
  {
    id: 'store_clashroyale',
    title: 'كلاش رويال استور',
    sub: 'شراء وبيع حسابات Clash Royale',
    emoji: '👑',
    bg: 'linear-gradient(155deg,#3b82f6 0%,#6d28d9 55%,#0f172a 100%)',
    accent: '#93c5fd'
  },
  {
    id: 'store_wwe',
    title: 'مصارعة WWE استور',
    sub: 'شراء وبيع حسابات WWE',
    emoji: '🤼',
    bg: 'linear-gradient(155deg,#e11d48 0%,#4c0519 55%,#090b1d 100%)',
    accent: '#fb7185'
  }
];

export default function StoresHubPanel({ unreadByRoom = {}, onSelectStore, onBack }) {
  const [search, setSearch] = useState('');

  const filteredStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return STORE_ROOMS;
    return STORE_ROOMS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.sub.toLowerCase().includes(q) || s.id.includes(q)
    );
  }, [search]);

  const featuredPes = filteredStores.filter((s) => s.featuredGroup === 'pes');
  const featuredPubg = filteredStores.filter((s) => s.featuredGroup === 'pubg');
  const otherStores = filteredStores.filter((s) => !s.featuredGroup);

  const renderStoreCard = (st) => {
    const badge = formatUnreadBadge(unreadByRoom[st.id] || 0);
    return (
      <button
        key={st.id}
        type="button"
        className="gh-game-card store-hub-card"
        style={{ background: st.bg, '--game-accent': st.accent, minHeight: 112 }}
        onClick={() => onSelectStore?.(st.id)}
      >
        {badge && <span className="cyber-corner-badge">{badge}</span>}
        <div className="gh-game-emoji">{st.emoji}</div>
        <div className="gh-game-info" style={{ textAlign: 'right', width: '100%' }}>
          {st.badge && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 10.5,
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: 999,
                marginBottom: 4,
                background: 'rgba(0,0,0,0.42)',
                border: `1px solid ${st.accent}`,
                color: '#fff'
              }}
            >
              {st.badge === 'تصنيف' ? <Trophy size={10} /> : <Tag size={10} />}
              {st.badge}
            </span>
          )}
          <strong style={{ display: 'block', fontSize: '0.92rem', lineHeight: 1.3 }}>{st.title}</strong>
          <span style={{ display: 'block', fontSize: '0.72rem', opacity: 0.85, marginTop: 2 }}>{st.sub}</span>
        </div>
        <span className="gh-game-play" style={{ marginTop: 6 }}>
          <ShoppingBag size={12} />
          <span>دخول الاستور</span>
          <ChevronLeft size={12} />
        </span>
      </button>
    );
  };

  return (
    <div className="gaming-hub-page" dir="rtl">
      {/* Top Bar */}
      <div className="gh-topbar">
        <span className="gh-circle-btn gold" aria-hidden="true">
          <ShoppingBag size={18} />
        </span>

        <div className="gh-title-center">
          <div className="gh-title-row">
            <ShoppingBag size={22} className="gh-pad-glow" />
            <h2 className="gh-title">المتاجر</h2>
          </div>
          <span>بيع وشراء وتصنيف حسابات الألعاب</span>
        </div>

        <button type="button" className="gh-circle-btn" onClick={onBack} title="رجوع">
          <ArrowLeft size={18} />
        </button>
      </div>

      <div className="gh-scroll-body">
        {/* Search Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 14,
            background: 'rgba(15, 23, 48, 0.78)',
            border: '1px solid rgba(168, 85, 247, 0.42)',
            marginBottom: 14
          }}
        >
          <Search size={16} color="#c084fc" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن متجر لعبة (ببجي، بيس، فورتنايت...)"
            style={{
              flex: 1,
              border: 0,
              background: 'transparent',
              color: '#f8fafc',
              fontSize: '0.86rem',
              outline: 'none',
              fontFamily: 'inherit'
            }}
          />
        </div>

        {/* Featured PES Dual Stores */}
        {featuredPes.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 8,
                fontSize: '0.86rem',
                fontWeight: 800,
                color: '#93c5fd'
              }}
            >
              <Sparkles size={15} />
              <span>⚽ متاجر بيس (تصنيف • بيع وشراء)</span>
            </div>
            <div className="gh-games-grid">{featuredPes.map(renderStoreCard)}</div>
          </div>
        )}

        {/* Featured PUBG Dual Stores */}
        {featuredPubg.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 8,
                fontSize: '0.86rem',
                fontWeight: 800,
                color: '#fcd34d'
              }}
            >
              <Sparkles size={15} />
              <span>🪖 متاجر ببجي (تصنيف • بيع وشراء)</span>
            </div>
            <div className="gh-games-grid">{featuredPubg.map(renderStoreCard)}</div>
          </div>
        )}

        <AdBannerSlot slotKey="stores-hub" height={115} />

        {/* All Other Game Stores */}
        {otherStores.length > 0 && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 8,
                fontSize: '0.86rem',
                fontWeight: 800,
                color: '#e9d5ff'
              }}
            >
              <ShoppingBag size={15} />
              <span>🛒 متاجر كل الألعاب (استور الحسابات)</span>
            </div>
            <div className="gh-games-grid">{otherStores.map(renderStoreCard)}</div>
          </div>
        )}

        {filteredStores.length === 0 && (
          <div className="community-empty" style={{ padding: 28 }}>
            مفيش متجر بالاسم ده — جرب كلمة بحث تانية!
          </div>
        )}
      </div>
    </div>
  );
}
