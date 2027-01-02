import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  Crown,
  Flame,
  Flag,
  Gamepad2,
  LayoutGrid,
  Play,
  Swords,
  Trophy,
  Users
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';

const GAME_CATALOG = [
  { id: 'pubg', title: 'PUBG', sub: 'MOBILE', ar: 'ببجي موبايل', cat: 'action', emoji: '🪖', bg: 'linear-gradient(155deg,#0ea5e9 0%,#1e3a5f 45%,#0f172a 100%)', accent: '#38bdf8' },
  { id: 'fortnite', title: 'FORTNITE', sub: 'BATTLE', ar: 'فورتنايت', cat: 'action', emoji: '⚡', bg: 'linear-gradient(155deg,#9333ea 0%,#4c1d95 50%,#1e1b4b 100%)', accent: '#c084fc' },
  { id: 'rocket', title: 'ROCKET', sub: 'LEAGUE', ar: 'روكيت ليج', cat: 'racing', emoji: '🚀', bg: 'linear-gradient(155deg,#2563eb 0%,#1d4ed8 45%,#0f172a 100%)', accent: '#60a5fa' },
  { id: 'minecraft', title: 'MINECRAFT', sub: 'CRAFT', ar: 'ماينكرافت', cat: 'other', emoji: '⛏️', bg: 'linear-gradient(155deg,#22c55e 0%,#15803d 48%,#14532d 100%)', accent: '#4ade80' },
  { id: 'gta5', title: 'GTA V', sub: 'ONLINE', ar: 'قراند 5', cat: 'action', emoji: '🚗', bg: 'linear-gradient(155deg,#f59e0b 0%,#b45309 48%,#1c1917 100%)', accent: '#fbbf24' },
  { id: 'freefire', title: 'FREE FIRE', sub: 'MAX', ar: 'فري فاير', cat: 'action', emoji: '🔥', bg: 'linear-gradient(155deg,#f97316 0%,#be123c 55%,#1f1024 100%)', accent: '#fb923c' },
  { id: 'fifa', title: 'FC 25', sub: 'FIFA', ar: 'فيفا', cat: 'sports', emoji: '⚽', bg: 'linear-gradient(155deg,#10b981 0%,#047857 50%,#064e3b 100%)', accent: '#34d399' },
  { id: 'cod', title: 'COD', sub: 'WARZONE', ar: 'كول أوف ديوتي', cat: 'action', emoji: '💣', bg: 'linear-gradient(155deg,#64748b 0%,#334155 50%,#0f172a 100%)', accent: '#94a3b8' },
  { id: 'valorant', title: 'VALORANT', sub: 'FPS', ar: 'فالورانت', cat: 'action', emoji: '🎯', bg: 'linear-gradient(155deg,#f43f5e 0%,#9f1239 50%,#1e1b4b 100%)', accent: '#fb7185' },
  { id: 'efootball', title: 'eFootball', sub: 'PRO', ar: 'إيفوتبول', cat: 'sports', emoji: '🏟️', bg: 'linear-gradient(155deg,#3b82f6 0%,#1e40af 50%,#0f172a 100%)', accent: '#60a5fa' },
  { id: 'roblox', title: 'ROBLOX', sub: 'WORLD', ar: 'روبلوكس', cat: 'other', emoji: '🧱', bg: 'linear-gradient(155deg,#ef4444 0%,#991b1b 50%,#18181b 100%)', accent: '#f87171' },
  { id: 'needforspeed', title: 'NFS', sub: 'RACING', ar: 'نيد فور سبيد', cat: 'racing', emoji: '🏎️', bg: 'linear-gradient(155deg,#ec4899 0%,#7e22ce 50%,#0f172a 100%)', accent: '#f472b6' },
  { id: 'amongus', title: 'AMONG US', sub: 'PARTY', ar: 'أمونج أص', cat: 'other', emoji: '🛸', bg: 'linear-gradient(155deg,#06b6d4 0%,#1d4ed8 50%,#0f172a 100%)', accent: '#22d3ee' },
  { id: 'pes', title: 'PES', sub: 'SOCCER', ar: 'بيس', cat: 'sports', emoji: '⚽', bg: 'linear-gradient(155deg,#eab308 0%,#1e3a8a 55%,#0f172a 100%)', accent: '#fde047' },
  { id: 'lol', title: 'LOL', sub: 'ARENA', ar: 'ليج أوف ليجندز', cat: 'other', emoji: '⚔️', bg: 'linear-gradient(155deg,#0284c7 0%,#312e81 55%,#090b1d 100%)', accent: '#38bdf8' },
  { id: 'cs2', title: 'CS2', sub: 'STRIKE', ar: 'كاونتر سترايك', cat: 'action', emoji: '🔫', bg: 'linear-gradient(155deg,#d97706 0%,#1e293b 55%,#090b1d 100%)', accent: '#f59e0b' },
  { id: 'apex', title: 'APEX', sub: 'LEGENDS', ar: 'أبيكس ليجندز', cat: 'action', emoji: '🦾', bg: 'linear-gradient(155deg,#dc2626 0%,#7f1d1d 55%,#18181b 100%)', accent: '#f87171' },
  { id: 'brawlstars', title: 'BRAWL', sub: 'STARS', ar: 'براول ستارز', cat: 'action', emoji: '⭐', bg: 'linear-gradient(155deg,#facc15 0%,#9333ea 58%,#1e1b4b 100%)', accent: '#fde047' },
  { id: 'clashroyale', title: 'CLASH', sub: 'ROYALE', ar: 'كلاش رويال', cat: 'other', emoji: '👑', bg: 'linear-gradient(155deg,#3b82f6 0%,#6d28d9 55%,#0f172a 100%)', accent: '#93c5fd' },
  { id: 'wwe', title: 'WWE', sub: 'RING', ar: 'مصارعة', cat: 'sports', emoji: '🤼', bg: 'linear-gradient(155deg,#e11d48 0%,#4c0519 55%,#090b1d 100%)', accent: '#fb7185' }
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
  onOpenTournaments,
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
    <div className="gaming-hub-page" dir="rtl">
      {/* Top Bar */}
      <div className="gh-topbar">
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
            <Gamepad2 size={24} className="gh-pad-glow" />
            <h2>الألعاب</h2>
          </div>
          <span>العب .. تواصل .. استمتع</span>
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
            <button
              type="button"
              className="gh-hero-cta"
              onClick={() => onSelectGame?.(visibleGames[0]?.id || 'pubg')}
            >
              <span>ابدأ اللعب الآن</span>
              <span className="gh-cta-circle">
                <ChevronLeft size={14} />
              </span>
            </button>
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

        {/* Section Heading */}
        <div className="gh-section-head">
          <span>🔥 أشهر الألعاب ({visibleGames.length})</span>
        </div>

        {/* 3-Column (mobile) / 5-Column (laptop) Game Poster Cards */}
        <div className="gh-games-grid">
          {visibleGames.map((g) => {
            const unread = Number(unreadByRoom[g.id] || 0);
            return (
              <button
                key={g.id}
                type="button"
                className="gh-game-card"
                style={{ background: g.bg, borderColor: `${g.accent}88` }}
                onClick={() => onSelectGame?.(g.id)}
              >
                {unread > 0 ? (
                  <span className="gh-card-badge">{formatUnreadBadge(unread)}</span>
                ) : (
                  <span className="gh-card-online-dot" />
                )}
                <div className="gh-card-emoji">{g.emoji}</div>
                <div className="gh-card-titles">
                  <strong>{g.title}</strong>
                  <span>{g.ar}</span>
                </div>
                <span className="gh-play-pill">
                  <Play size={10} fill="currentColor" />
                  <span>العب الآن</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Gold Tournaments Banner */}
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
