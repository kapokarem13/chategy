import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  Crown,
  Flame,
  Flag,
  Gamepad2,
  LayoutGrid,
  Swords,
  Trophy,
  Users
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';
import AdBannerSlot from './AdBannerSlot.jsx';
import GameNeonCard, { CyberCrownFooter, CyberSectionDivider } from './GameNeonCard.jsx';

const GAME_CATALOG = [
  { id: 'pubg', title: 'ببجي موبايل', sub: 'PUBG Mobile', cat: 'action', bg: 'linear-gradient(155deg,#0ea5e9 0%,#1e3a8a 48%,#090e2c 100%)', accent: '#38bdf8' },
  { id: 'fortnite', title: 'فورتنايت', sub: 'Fortnite Battle', cat: 'action', bg: 'linear-gradient(155deg,#9333ea 0%,#581c87 48%,#1e1042 100%)', accent: '#c084fc' },
  { id: 'freefire', title: 'فري فاير', sub: 'Free Fire MAX', cat: 'action', bg: 'linear-gradient(155deg,#f97316 0%,#c2183a 52%,#3a0814 100%)', accent: '#fb923c' },
  { id: 'fifa', title: 'FC 27', sub: 'FIFA / FC 27', cat: 'sports', bg: 'linear-gradient(155deg,#10b981 0%,#047857 50%,#03281d 100%)', accent: '#34d399' },
  { id: 'gta5', title: 'قراند 5', sub: 'GTA V Online', cat: 'action', bg: 'linear-gradient(155deg,#f59e0b 0%,#c2410c 50%,#361205 100%)', accent: '#fbbf24' },
  { id: 'minecraft', title: 'ماينكرافت', sub: 'Minecraft', cat: 'other', bg: 'linear-gradient(155deg,#22c55e 0%,#15803d 50%,#062c14 100%)', accent: '#4ade80' },
  { id: 'rocket', title: 'روكيت ليج', sub: 'Rocket League', cat: 'racing', bg: 'linear-gradient(155deg,#3b82f6 0%,#1d4ed8 50%,#0c1744 100%)', accent: '#60a5fa' },
  { id: 'cod', title: 'كول أوف ديوتي', sub: 'COD / Warzone', cat: 'action', bg: 'linear-gradient(155deg,#64748b 0%,#334155 50%,#0f172a 100%)', accent: '#94a3b8' },
  { id: 'valorant', title: 'فالورانت', sub: 'Valorant FPS', cat: 'action', bg: 'linear-gradient(155deg,#f43f5e 0%,#be123c 50%,#3b071c 100%)', accent: '#fb7185' },
  { id: 'roblox', title: 'روبلوكس', sub: 'Roblox World', cat: 'other', bg: 'linear-gradient(155deg,#e11d48 0%,#9f1239 50%,#320816 100%)', accent: '#f43f5e' },
  { id: 'needforspeed', title: 'نيد فور سبيد', sub: 'Need For Speed', cat: 'racing', bg: 'linear-gradient(155deg,#ec4899 0%,#9333ea 52%,#2a0b4a 100%)', accent: '#f472b6' },
  { id: 'amongus', title: 'أمونج أص', sub: 'Among Us', cat: 'other', bg: 'linear-gradient(155deg,#06b6d4 0%,#1d4ed8 52%,#0b1544 100%)', accent: '#38bdf8' },
  { id: 'lol', title: 'ليج أوف ليجندز', sub: 'League of Legends', cat: 'other', bg: 'linear-gradient(155deg,#2563eb 0%,#1e3a8a 52%,#090e30 100%)', accent: '#60a5fa' },
  { id: 'cs2', title: 'كاونتر سترايك', sub: 'Counter-Strike 2', cat: 'action', bg: 'linear-gradient(155deg,#eab308 0%,#854d0e 52%,#221506 100%)', accent: '#facc15' },
  { id: 'apex', title: 'أبيكس ليجندز', sub: 'Apex Legends', cat: 'action', bg: 'linear-gradient(155deg,#ef4444 0%,#991b1b 52%,#33090b 100%)', accent: '#f87171' },
  { id: 'brawlstars', title: 'براول ستارز', sub: 'Brawl Stars', cat: 'action', bg: 'linear-gradient(155deg,#f59e0b 0%,#9333ea 56%,#280a48 100%)', accent: '#fde047' },
  { id: 'clashroyale', title: 'كلاش رويال', sub: 'Clash Royale', cat: 'other', bg: 'linear-gradient(155deg,#3b82f6 0%,#6d28d9 52%,#1b0e44 100%)', accent: '#818cf8' },
  { id: 'efootball', title: 'إيفوتبول', sub: 'eFootball PRO', cat: 'sports', bg: 'linear-gradient(155deg,#2563eb 0%,#1e40af 52%,#0b1338 100%)', accent: '#60a5fa' },
  { id: 'wwe', title: 'مصارعة WWE', sub: 'WWE Ring', cat: 'sports', bg: 'linear-gradient(155deg,#e11d48 0%,#881337 52%,#2a0715 100%)', accent: '#fb7185' }
];

const CATEGORIES = [
  { id: 'all', label: 'الكل', icon: Flame },
  { id: 'action', label: 'أكشن', icon: Swords },
  { id: 'racing', label: 'سباق', icon: Flag },
  { id: 'sports', label: 'رياضة', icon: Trophy },
  { id: 'other', label: 'أخرى', icon: LayoutGrid }
];

export default function GamingHubPanel({
  unreadByRoom = {},
  friends = [],
  avatarsByUid = {},
  onSelectGame,
  onOpenFriends,
  onBack
}) {
  const [cat, setCat] = useState('all');
  const [tournamentsOpen, setTournamentsOpen] = useState(false);

  const visibleGames = useMemo(() => {
    if (cat === 'all') return GAME_CATALOG;
    return GAME_CATALOG.filter((g) => g.cat === cat);
  }, [cat]);

  return (
    <div className="gaming-hub-page cyber-stores-page" dir="rtl">
      {/* Top Bar matching Cyber Neon mockup */}
      <div className="gh-topbar cnc-topbar">
        <button
          type="button"
          className="gh-circle-btn gold"
          onClick={() => setTournamentsOpen(true)}
          title="بطولات ChatEGY"
        >
          <Trophy size={18} />
        </button>

        <div className="gh-title-center">
          <div className="gh-title-row">
            <Gamepad2 size={22} className="gh-pad-glow" />
            <h2 className="gh-title">الألعاب</h2>
          </div>
          <div className="cnc-topbar-sub-wrap">
            <span className="cnc-sub-line" />
            <span>العب .. تواصل .. استمتع</span>
            <span className="cnc-sub-line" />
          </div>
        </div>

        <button type="button" className="gh-circle-btn" onClick={onBack} title="رجوع">
          <ArrowLeft size={18} />
        </button>
      </div>

      <div className="gh-scroll-body">
        {/* Epic Gaming Hero Banner */}
        <div className="gh-hero-card">
          <img src="/hero-gaming.jpg" alt="" className="gh-hero-img" loading="eager" decoding="async" />
          <div className="gh-hero-shade" />
          <div className="gh-hero-content">
            <div className="gh-hero-kicker">عالم الألعاب</div>
            <h3 className="gh-hero-brand">
              في <span>ChatEGY</span>
            </h3>
            <p className="gh-hero-sub">ألعاب متنوعة .. منافسات مثيرة واستمتع مع أصدقائك</p>
            <span className="gh-hero-cta" style={{ cursor: 'default', pointerEvents: 'none' }}>
              <span>ابدأ اللعب الآن</span>
            </span>
          </div>
        </div>

        {/* 5 Category Filter Pills */}
        <div className="gh-cats-row">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`gh-cat-pill ${active ? 'active' : ''}`}
                onClick={() => setCat(c.id)}
              >
                <Icon size={18} />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Beveled Cyber Neon Section Divider */}
        <CyberSectionDivider
          icon={<Gamepad2 size={15} color="#c084fc" />}
          text={`غرف كل الألعاب (${visibleGames.length})`}
        />

        {/* 3-Column (mobile) / 5-Column (laptop) Cyber Neon Game Cards */}
        <div className="cnc-grid">
          {visibleGames.map((g) => {
            const unread = Number(unreadByRoom[g.id] || 0);
            return (
              <GameNeonCard
                key={g.id}
                gameKey={g.id}
                title={g.title}
                sub={g.sub}
                bg={g.bg}
                accent={g.accent}
                unreadLabel={unread > 0 ? formatUnreadBadge(unread) : ''}
                showOnlineDot={unread === 0}
                onClick={() => onSelectGame?.(g.id)}
              />
            );
          })}
        </div>

        {/* Gold Tournaments Banner (Empty — Coming Soon) */}
        <div
          role="button"
          tabIndex={0}
          className="gh-tournament-banner"
          onClick={() => setTournamentsOpen(true)}
          onKeyDown={(e) => e.key === 'Enter' && setTournamentsOpen(true)}
        >
          <div className="gh-tourn-trophy">
            <Trophy size={36} />
          </div>
          <div className="gh-tourn-text">
            <strong>
              بطولات ChatEGY <Crown size={15} color="#facc15" style={{ verticalAlign: 'middle' }} />
            </strong>
            <span>قريباً — استعد للمنافسات والجوائز المميزة!</span>
          </div>
          <span className="gh-tourn-btn">
            <span>قريباً</span>
            <ChevronLeft size={14} />
          </span>
        </div>

        <AdBannerSlot slotKey="gaming-hub" height={110} />

        {/* Friends in Games Row */}
        <div className="gh-friends-box">
          <div className="gh-friends-head">
            <span>
              <Users size={16} color="#38bdf8" style={{ verticalAlign: 'middle', marginLeft: 5 }} />
              أصدقائك في الألعاب
            </span>
            <button type="button" className="gh-friends-all" onClick={onOpenFriends}>
              <span>عرض الكل</span>
              <ArrowLeft size={13} />
            </button>
          </div>
          <div className="gh-friends-avatars">
            {friends.length > 0 ? (
              friends.slice(0, 6).map((f) => {
                const pic = avatarsByUid[f.uid] || f.photo || '';
                return (
                  <button
                    key={f.uid}
                    type="button"
                    className="gh-friend-avatar-btn"
                    onClick={onOpenFriends}
                    title={f.name}
                  >
                    {pic ? (
                      <img src={pic} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      <span>{String(f.name || 'ل').slice(0, 1)}</span>
                    )}
                    <em className="gh-friend-dot" />
                  </button>
                );
              })
            ) : (
              <button type="button" className="gh-friends-empty" onClick={onOpenFriends}>
                <Gamepad2 size={16} />
                <span>أضف أصدقاء عشان تلعبوا سوا في الغرف!</span>
              </button>
            )}
          </div>
        </div>

        <CyberCrownFooter />
      </div>

      {tournamentsOpen && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 10020 }}
          onClick={() => setTournamentsOpen(false)}
        >
          <div
            className="modal"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            style={{
              textAlign: 'center',
              background: 'linear-gradient(160deg, #131032, #060714)',
              border: '1.5px solid rgba(250, 204, 21, 0.7)',
              boxShadow: '0 0 34px rgba(245, 158, 11, 0.28)',
              borderRadius: 22,
              padding: '28px 22px',
              maxWidth: 340
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <Trophy size={48} color="#fde047" style={{ filter: 'drop-shadow(0 0 14px rgba(250,204,21,0.85))' }} />
            </div>
            <h3 style={{ margin: '0 0 8px', color: '#fef08a', fontSize: '1.2rem' }}>
              بطولات ChatEGY 👑
            </h3>
            <p style={{ margin: '0 0 18px', color: '#e2e8f0', fontSize: '0.95rem', fontWeight: 700 }}>
              قريباً... 🔥
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setTournamentsOpen(false)}
              style={{ width: '100%', justifyContent: 'center' }}
            >
              رجوع
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
