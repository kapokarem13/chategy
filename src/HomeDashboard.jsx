import React from 'react';
import {
  BookOpen,
  ChevronLeft,
  Clock,
  Crown,
  Diamond,
  Film,
  Gamepad2,
  Globe,
  Headphones,
  Home,
  MessageCircle,
  Mic,
  Rocket,
  Search,
  Shuffle,
  Smartphone,
  Sparkles,
  User,
  Users
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';
import { useProfileAvatars } from './useProfileAvatars';

function CornerBadge({ count }) {
  const label = formatUnreadBadge(count);
  if (!label) return null;
  return <span className="dash-corner-badge">{label}</span>;
}

export default function HomeDashboard({
  user,
  isOwner,
  counts = {},
  composerElement,
  onOpenCommunity,
  onOpenProfile,
  onOpenSupport,
  onOpenPricing,
  onOpenSidebar,
  onOpenLiveVoice,
  onSignIn
}) {
  const avatars = useProfileAvatars(user?.uid ? [user.uid] : [], Boolean(user?.uid));
  const myAvatar = (user?.uid && avatars[user.uid]) || user?.photoURL || '';
  const displayName = user?.displayName || 'زائر شات إيجي';
  const email = user?.email || 'سجّل بحساب Google عشان تفتح كل المميزات';

  const {
    publicUnread = 0,
    gamingUnread = 0,
    friendsUnread = 0,
    matchWaiting = 0,
    voiceActive = 0,
    groupsUnread = 0,
    totalUnread = 0
  } = counts;

  return (
    <div className="cyber-dashboard" dir="rtl">
      {/* 1. Hero Welcome Banner */}
      <div className="cyber-hero-card">
        <img
          src="/hero-ai-banner.jpg"
          alt=""
          className="cyber-hero-bg-img"
          loading="eager"
          decoding="async"
        />
        <div className="cyber-hero-overlay" />
        <div className="cyber-hero-content">
          <h2 className="cyber-hero-title">👋 أهلاً بك في شات إيجي</h2>
          <p className="cyber-hero-sub">
            ذكاء اصطناعي متكامل — شرح محاضرات سلايد سلايد، غرف محادثة، ريلز بـ 13 فئة، 20 غرفة جيمنج، ولايف فويس
          </p>
          <div className="cyber-hero-actions">
            <button
              type="button"
              className="cyber-hero-cta"
              onClick={() => onOpenCommunity('lobby')}
            >
              <span>اكتشف كل المميزات</span>
              <span className="cyber-cta-arrow">
                <ChevronLeft size={15} />
              </span>
            </button>
            <button
              type="button"
              className="cyber-hero-cta secondary"
              onClick={onOpenLiveVoice}
            >
              <Mic size={15} />
              <span>لايف فويس</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Quick AI Composer (so you can ask ChatEGY AI right from Home!) */}
      <div className="cyber-home-composer">{composerElement}</div>

      {/* 3. 2x2 Neon Feature Cards with Red Corner Notification Badges */}
      <div className="cyber-grid-2">
        <button
          type="button"
          className="cyber-neon-card card-teal"
          onClick={() => onOpenCommunity('public')}
        >
          <CornerBadge count={publicUnread} />
          <div className="cyber-card-icon">
            <Globe size={28} />
          </div>
          <div className="cyber-card-text">
            <strong>الشات العام</strong>
            <span>كل الناس أونلاين</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={15} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-magenta"
          onClick={() => onOpenCommunity('voice')}
        >
          <CornerBadge count={voiceActive} />
          <div className="cyber-card-icon">
            <Mic size={28} />
          </div>
          <div className="cyber-card-text">
            <strong>شات صوتي بس</strong>
            <span>كلام صوتي لايف</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={15} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-blue"
          onClick={() => onOpenCommunity('friends')}
        >
          <CornerBadge count={friendsUnread} />
          <div className="cyber-card-icon">
            <Users size={28} />
          </div>
          <div className="cyber-card-text">
            <strong>الأصدقاء</strong>
            <span>شات خاص ومكالمات</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={15} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-amber"
          onClick={() => onOpenCommunity('match')}
        >
          <CornerBadge count={matchWaiting} />
          <div className="cyber-card-icon">
            <Shuffle size={28} />
          </div>
          <div className="cyber-card-text">
            <strong>ماتشميكنج (2 بس)</strong>
            <span>تعرّف على حد عشوائي</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={15} />
          </span>
        </button>
      </div>

      {/* 4. Wide Cyan Neon Banner: Study Rooms + Reels & Video */}
      <button
        type="button"
        className="cyber-wide-banner"
        onClick={() => onOpenCommunity('reels')}
      >
        <CornerBadge count={groupsUnread} />
        <div className="cyber-wide-icon">
          <Film size={28} />
        </div>
        <div className="cyber-wide-text">
          <strong>ريلز شات إيجي + غرف AI وفيديو 🎬</strong>
          <span>اتفرج على ريلز عربية لا نهائية أو ادخل غرف المذاكرة مع الذكاء الاصطناعي</span>
        </div>
        <span className="cyber-card-chevron">
          <ChevronLeft size={16} />
        </span>
      </button>

      {/* 5. User Profile Card */}
      <button
        type="button"
        className="cyber-profile-card"
        onClick={() => (user ? onOpenProfile() : onSignIn())}
      >
        <div className="cyber-profile-avatar-wrap">
          {myAvatar ? (
            <img src={myAvatar} alt="" className="cyber-profile-avatar" referrerPolicy="no-referrer" />
          ) : (
            <div className="cyber-profile-avatar fallback">
              {String(displayName).slice(0, 1).toUpperCase()}
            </div>
          )}
          {friendsUnread > 0 && <span className="dash-corner-badge small">{formatUnreadBadge(friendsUnread)}</span>}
        </div>
        <div className="cyber-profile-info">
          <strong>
            {displayName} {isOwner && <Crown size={15} color="#facc15" style={{ verticalAlign: 'middle' }} />}
          </strong>
          <span>{email}</span>
        </div>
        <ChevronLeft size={20} color="#c084fc" />
      </button>

      {/* 6. 3x2 Dark Glass Quick-Action Grid */}
      <div className="cyber-grid-3">
        <button
          type="button"
          className="cyber-mini-tile"
          onClick={onOpenSupport}
        >
          <Headphones size={22} className="tile-icon cyan" />
          <strong>الدعم الفني</strong>
          <span>نحن معك لمساعدتك</span>
        </button>

        <button
          type="button"
          className="cyber-mini-tile"
          onClick={() => onOpenCommunity('study')}
        >
          <CornerBadge count={groupsUnread} />
          <BookOpen size={22} className="tile-icon sky" />
          <strong>غرف المذاكرة</strong>
          <span>شرح ومذاكرة جماعية</span>
        </button>

        <button
          type="button"
          className="cyber-mini-tile"
          onClick={() => onOpenCommunity('gaming')}
        >
          <CornerBadge count={gamingUnread} />
          <Gamepad2 size={22} className="tile-icon indigo" />
          <strong>ألعاب وجيمنج</strong>
          <span>20 غرفة ألعاب</span>
        </button>

        <a
          href="/download.html"
          target="_blank"
          rel="noopener noreferrer"
          className="cyber-mini-tile"
        >
          <Smartphone size={22} className="tile-icon teal" />
          <strong>تحميل التطبيق</strong>
          <span>أندرويد وويب</span>
        </a>

        <button
          type="button"
          className="cyber-mini-tile"
          onClick={onOpenSidebar}
        >
          <Clock size={22} className="tile-icon violet" />
          <strong>سجل المحادثات</strong>
          <span>لا تفقد محادثاتك</span>
        </button>

        <button
          type="button"
          className="cyber-mini-tile"
          onClick={() => onOpenCommunity('groups')}
        >
          <Rocket size={22} className="tile-icon pink" />
          <strong>الجروبات</strong>
          <span>شات مع صحابك</span>
        </button>
      </div>

      {/* 7. Gold VIP Banner */}
      <button type="button" className="cyber-vip-banner" onClick={onOpenPricing}>
        <span className="cyber-vip-gem">
          <Diamond size={22} />
        </span>
        <div className="cyber-vip-text">
          <strong>احصل على النسخة المميزة الآن</strong>
          <span>مميزات أكثر .. تجربة أفضل</span>
        </div>
        <span className="cyber-vip-arrow">
          <ChevronLeft size={16} />
        </span>
      </button>

      {/* 8. Floating Bottom Navigation Bar */}
      <nav className="cyber-bottom-nav" aria-label="التنقل الرئيسي">
        <button
          type="button"
          className="cyber-nav-item active"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <CornerBadge count={totalUnread} />
          <Home size={20} />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => onOpenCommunity('reels')}
        >
          <Search size={20} />
          <span>استكشاف</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => onOpenCommunity('lobby')}
        >
          <CornerBadge count={totalUnread} />
          <MessageCircle size={20} />
          <span>المحادثات</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => (user ? onOpenProfile() : onSignIn())}
        >
          <User size={20} />
          <span>حسابي</span>
        </button>
      </nav>
    </div>
  );
}
