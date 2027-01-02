import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, ShoppingBag, ShoppingCart, Sparkles } from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';
import AdBannerSlot from './AdBannerSlot.jsx';
import GameNeonCard, { CyberCrownFooter, CyberSectionDivider } from './GameNeonCard.jsx';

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
    iconKey: 'rank',
    featuredGroup: 'pes',
    title: 'بيس استور — تصنيف',
    sub: 'تصنيف وتقييم حسابات بيس',
    badge: 'تصنيف',
    bg: 'linear-gradient(155deg,#2563eb 0%,#1d4ed8 46%,#0c1445 100%)',
    accent: '#60a5fa'
  },
  {
    id: 'store_pes_buy',
    iconKey: 'pes',
    featuredGroup: 'pes',
    title: 'بيس استور — بيع وشراء',
    sub: 'بيع وشراء حسابات بيس',
    badge: 'بيع وشراء',
    bg: 'linear-gradient(155deg,#06b6d4 0%,#1d4ed8 48%,#0b1338 100%)',
    accent: '#38bdf8'
  },
  {
    id: 'store_pubg_rank',
    iconKey: 'rank',
    featuredGroup: 'pubg',
    title: 'ببجي استور — تصنيف',
    sub: 'تصنيف وتقييم حسابات ببجي',
    badge: 'تصنيف',
    bg: 'linear-gradient(155deg,#f59e0b 0%,#b45309 48%,#291306 100%)',
    accent: '#fbbf24'
  },
  {
    id: 'store_pubg_buy',
    iconKey: 'pubg',
    featuredGroup: 'pubg',
    title: 'ببجي استور — بيع وشراء',
    sub: 'بيع وشراء حسابات ببجي',
    badge: 'بيع وشراء',
    bg: 'linear-gradient(155deg,#f97316 0%,#b91c1c 48%,#300a0a 100%)',
    accent: '#fb923c'
  },
  // All Other Game Stores matching the exact mockup order, gradients & icons!
  {
    id: 'store_fortnite',
    iconKey: 'fortnite',
    title: 'فورتنايت استور',
    sub: 'شراء وبيع حسابات Fortnite',
    bg: 'linear-gradient(155deg,#9333ea 0%,#581c87 48%,#1e1042 100%)',
    accent: '#c084fc'
  },
  {
    id: 'store_freefire',
    iconKey: 'freefire',
    title: 'فري فاير استور',
    sub: 'شراء وبيع حسابات Free Fire',
    bg: 'linear-gradient(155deg,#f97316 0%,#c2183a 52%,#3a0814 100%)',
    accent: '#fb923c'
  },
  {
    id: 'store_fifa',
    iconKey: 'fifa',
    title: 'FC 27 استور',
    sub: 'شراء وبيع حسابات وكوينز FC 27',
    bg: 'linear-gradient(155deg,#10b981 0%,#047857 50%,#03281d 100%)',
    accent: '#34d399'
  },
  {
    id: 'store_gta5',
    iconKey: 'gta5',
    title: 'قراند 5 استور',
    sub: 'شراء وبيع حسابات GTA V Online',
    bg: 'linear-gradient(155deg,#f59e0b 0%,#c2410c 50%,#361205 100%)',
    accent: '#fbbf24'
  },
  {
    id: 'store_minecraft',
    iconKey: 'minecraft',
    title: 'ماينكرافت استور',
    sub: 'شراء وبيع حسابات Minecraft',
    bg: 'linear-gradient(155deg,#22c55e 0%,#15803d 50%,#062c14 100%)',
    accent: '#4ade80'
  },
  {
    id: 'store_rocket',
    iconKey: 'rocket',
    title: 'روكيت ليج استور',
    sub: 'شراء وبيع حسابات Rocket League',
    bg: 'linear-gradient(155deg,#3b82f6 0%,#1d4ed8 50%,#0c1744 100%)',
    accent: '#60a5fa'
  },
  {
    id: 'store_cod',
    iconKey: 'cod',
    title: 'كول أوف ديوتي استور',
    sub: 'شراء وبيع حسابات COD / Warzone',
    bg: 'linear-gradient(155deg,#64748b 0%,#334155 50%,#0f172a 100%)',
    accent: '#94a3b8'
  },
  {
    id: 'store_valorant',
    iconKey: 'valorant',
    title: 'فالورانت استور',
    sub: 'شراء وبيع حسابات Valorant',
    bg: 'linear-gradient(155deg,#f43f5e 0%,#be123c 50%,#3b071c 100%)',
    accent: '#fb7185'
  },
  {
    id: 'store_roblox',
    iconKey: 'roblox',
    title: 'روبلوكس استور',
    sub: 'شراء وبيع حسابات Roblox',
    bg: 'linear-gradient(155deg,#e11d48 0%,#9f1239 50%,#320816 100%)',
    accent: '#f43f5e'
  },
  {
    id: 'store_needforspeed',
    iconKey: 'needforspeed',
    title: 'نيد فور سبيد استور',
    sub: 'شراء وبيع حسابات Need For Speed',
    bg: 'linear-gradient(155deg,#ec4899 0%,#9333ea 52%,#2a0b4a 100%)',
    accent: '#f472b6'
  },
  {
    id: 'store_amongus',
    iconKey: 'amongus',
    title: 'أمونج أص استور',
    sub: 'شراء وبيع حسابات Among Us',
    bg: 'linear-gradient(155deg,#06b6d4 0%,#1d4ed8 52%,#0b1544 100%)',
    accent: '#38bdf8'
  },
  {
    id: 'store_lol',
    iconKey: 'lol',
    title: 'ليج أوف ليجندز استور',
    sub: 'شراء وبيع حسابات League of Legends',
    bg: 'linear-gradient(155deg,#2563eb 0%,#1e3a8a 52%,#090e30 100%)',
    accent: '#60a5fa'
  },
  {
    id: 'store_cs2',
    iconKey: 'cs2',
    title: 'كاونتر سترايك استور',
    sub: 'شراء وبيع حسابات وسكنات CS2',
    bg: 'linear-gradient(155deg,#eab308 0%,#854d0e 52%,#221506 100%)',
    accent: '#facc15'
  },
  {
    id: 'store_apex',
    iconKey: 'apex',
    title: 'أبيكس ليجندز استور',
    sub: 'شراء وبيع حسابات Apex Legends',
    bg: 'linear-gradient(155deg,#ef4444 0%,#991b1b 52%,#33090b 100%)',
    accent: '#f87171'
  },
  {
    id: 'store_brawlstars',
    iconKey: 'brawlstars',
    title: 'براول ستارز استور',
    sub: 'شراء وبيع حسابات Brawl Stars',
    bg: 'linear-gradient(155deg,#f59e0b 0%,#9333ea 56%,#280a48 100%)',
    accent: '#fde047'
  },
  {
    id: 'store_clashroyale',
    iconKey: 'clashroyale',
    title: 'كلاش رويال استور',
    sub: 'شراء وبيع حسابات Clash Royale',
    bg: 'linear-gradient(155deg,#3b82f6 0%,#6d28d9 52%,#1b0e44 100%)',
    accent: '#818cf8'
  },
  {
    id: 'store_wwe',
    iconKey: 'wwe',
    title: 'مصارعة WWE استور',
    sub: 'شراء وبيع حسابات WWE',
    bg: 'linear-gradient(155deg,#e11d48 0%,#881337 52%,#2a0715 100%)',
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

  const featuredStores = filteredStores.filter((s) => Boolean(s.featuredGroup));
  const otherStores = filteredStores.filter((s) => !s.featuredGroup);

  return (
    <div className="gaming-hub-page cyber-stores-page" dir="rtl">
      {/* Top Bar matching mockup: Gold Bag (Right) | Centered Title + Subtitle | Purple Back Circle (Left) */}
      <div className="gh-topbar cnc-topbar">
        <span className="gh-circle-btn gold" aria-hidden="true">
          <ShoppingBag size={18} />
        </span>

        <div className="gh-title-center">
          <div className="gh-title-row">
            <ShoppingBag size={20} className="gh-pad-glow" />
            <h2 className="gh-title">المتاجر</h2>
          </div>
          <div className="cnc-topbar-sub-wrap">
            <span className="cnc-sub-line" />
            <span>بيع وشراء وتصنيف حسابات الألعاب</span>
            <span className="cnc-sub-line" />
          </div>
        </div>

        <button type="button" className="gh-circle-btn" onClick={onBack} title="رجوع">
          <ArrowLeft size={18} />
        </button>
      </div>

      <div className="gh-scroll-body">
        {/* Cyber Neon Stores Hero Artwork */}
        <div className="cnc-stores-hero">
          <img
            src="/stores-art/hero-stores.jpg"
            alt="المتاجر — كل ما تحتاجه من حسابات الألعاب"
            className="cnc-stores-hero-img"
            loading="eager"
            decoding="async"
          />
        </div>

        {/* Neon Search Pill */}
        <div className="cnc-search-bar">
          <Search size={16} color="#c084fc" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن متجر لعبة (ببجي، بيس، فورتنايت...)"
          />
        </div>

        {/* Featured Dual Stores: PES & PUBG (Rank + Buy/Sell) */}
        {featuredStores.length > 0 && (
          <>
            <CyberSectionDivider
              icon={<Sparkles size={14} color="#fde047" />}
              text="متاجر بيس وببجي (تصنيف • بيع وشراء)"
            />
            <div className="cnc-grid cnc-grid-2">
              {featuredStores.map((st) => (
                <GameNeonCard
                  key={st.id}
                  gameKey={st.iconKey}
                  title={st.title}
                  sub={st.sub}
                  bg={st.bg}
                  accent={st.accent}
                  badgeText={st.badge}
                  unreadLabel={formatUnreadBadge(unreadByRoom[st.id] || 0)}
                  onClick={() => onSelectStore?.(st.id)}
                />
              ))}
            </div>
          </>
        )}

        <AdBannerSlot slotKey="stores-hub" height={110} />

        {/* All Other Game Stores (3 columns on mobile, 5 on laptop — exact mockup style!) */}
        {otherStores.length > 0 && (
          <>
            <CyberSectionDivider
              icon={<ShoppingCart size={15} color="#c084fc" />}
              text="متاجر كل الألعاب (استور الحسابات)"
            />
            <div className="cnc-grid">
              {otherStores.map((st) => (
                <GameNeonCard
                  key={st.id}
                  gameKey={st.iconKey}
                  title={st.title}
                  sub={st.sub}
                  bg={st.bg}
                  accent={st.accent}
                  unreadLabel={formatUnreadBadge(unreadByRoom[st.id] || 0)}
                  onClick={() => onSelectStore?.(st.id)}
                />
              ))}
            </div>
          </>
        )}

        {filteredStores.length === 0 && (
          <div className="community-empty" style={{ padding: 28 }}>
            مفيش متجر بالاسم ده — جرب كلمة بحث تانية!
          </div>
        )}

        <CyberCrownFooter />
      </div>
    </div>
  );
}
