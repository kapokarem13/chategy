import React from 'react';
import {
  BookOpen,
  ChevronLeft,
  Clock,
  Compass,
  Crown,
  Film,
  Gamepad2,
  Globe,
  Headphones,
  Home,
  MessageCircle,
  Mic,
  ShoppingBag,
  Smartphone,
  Swords,
  Trophy,
  User,
  Users
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';
import { useProfileAvatars } from './useProfileAvatars';
import AdBannerSlot from './AdBannerSlot.jsx';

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
    storesUnread = 0,
    friendsUnread = 0,
    matchWaiting = 0,
    voiceActive = 0,
    groupsUnread = 0,
    totalUnread = 0
  } = counts;

  return (
    <div className="cyber-dashboard" dir="rtl">
      {/* 1. Hooded Cyber Hero Welcome Banner */}
      <div className="cyber-hero-card">
        <img
          src="/hero-cyber-hood.jpg"
          alt=""
          className="cyber-hero-bg-img"
          loading="eager"
          decoding="async"
        />
        <div className="cyber-hero-overlay" />
        <div className="cyber-hero-content">
          <div className="cyber-hero-kicker">أهلاً بك في</div>
          <h2 className="cyber-hero-brand">
            <span dir="ltr" style={{ display: 'inline-flex' }}>
              <span className="brand-white">Chat</span>
              <span className="brand-purple">EGY</span>
            </span>
            <Crown size={22} className="brand-crown" />
          </h2>
          <p className="cyber-hero-tagline">تواصل . العب . تعلم . استمتع</p>
          <div className="cyber-hero-actions">
            <button
              type="button"
              className="cyber-hero-cta"
              onClick={() => onOpenCommunity('public')}
            >
              <span>اكتشف كل المميزات</span>
              <span className="cyber-cta-arrow">
                <ChevronLeft size={14} />
              </span>
            </button>
            <button
              type="button"
              className="cyber-hero-cta secondary"
              onClick={onOpenLiveVoice}
            >
              <Mic size={14} />
              <span>لايف فويس</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Quick AI Composer */}
      <div className="cyber-home-composer">{composerElement}</div>

      {/* 3. Main Neon Feature Cards (including dedicated Neon Reels card!) */}
      <div className="cyber-grid-2">
        <button
          type="button"
          className="cyber-neon-card card-rose"
          onClick={() => onOpenCommunity('reels')}
        >
          <div className="cyber-card-bloom bloom-rose" />
          <div className="cyber-card-icon icon-rose">
            <Film size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>ريلز</strong>
            <span>فيديوهات عربية لا نهائية</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-cyan"
          onClick={() => onOpenCommunity('public')}
        >
          <CornerBadge count={publicUnread} />
          <div className="cyber-card-bloom bloom-cyan" />
          <div className="cyber-card-icon icon-cyan">
            <Globe size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>الشات العام</strong>
            <span>كل الناس أونلاين</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-magenta"
          onClick={() => onOpenCommunity('voice')}
        >
          <CornerBadge count={voiceActive} />
          <div className="cyber-card-bloom bloom-magenta" />
          <div className="cyber-card-icon icon-magenta">
            <Mic size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>شات صوتي</strong>
            <span>كلام صوتي لايف</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-emerald"
          onClick={() => onOpenCommunity('friends')}
        >
          <CornerBadge count={friendsUnread} />
          <div className="cyber-card-bloom bloom-emerald" />
          <div className="cyber-card-icon icon-emerald">
            <Users size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>الأصدقاء</strong>
            <span>شات خاص ومكالمات</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-gold"
          onClick={() => onOpenCommunity('match')}
        >
          <CornerBadge count={matchWaiting} />
          <div className="cyber-card-bloom bloom-gold" />
          <div className="cyber-card-icon icon-gold">
            <Swords size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>ماتشميكنج (2 بس)</strong>
            <span>تعرّف على حد عشوائي</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>

        <button
          type="button"
          className="cyber-neon-card card-violet"
          onClick={() => onOpenCommunity('gaming')}
        >
          <CornerBadge count={gamingUnread} />
          <div className="cyber-card-bloom bloom-violet" />
          <div className="cyber-card-icon icon-violet">
            <Gamepad2 size={26} />
          </div>
          <div className="cyber-card-text">
            <strong>الألعاب</strong>
            <span>20 غرفة ألعاب وتحديات</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={14} />
          </span>
        </button>
      </div>

      {/* 4. Wide AI+Reels Banner & Profile Card (stacked on mobile, 2-col on laptop!) */}
      <div className="cyber-mid-row">
        <button
          type="button"
          className="cyber-wide-banner"
          onClick={() => onOpenCommunity('reels')}
        >
          <CornerBadge count={groupsUnread} />
          <div className="cyber-wide-bloom" />
          <div className="cyber-wide-icon">
            <Film size={26} />
          </div>
          <div className="cyber-wide-text">
            <strong>غرف المحادثة مع AI + ريلز وفيديو 🎬</strong>
            <span>دردش مع الذكاء الاصطناعي أو شاهد ريلز وفيديوهات مميزة</span>
          </div>
          <span className="cyber-card-chevron">
            <ChevronLeft size={15} />
          </span>
        </button>

        <div
          role="button"
          tabIndex={0}
          className="cyber-profile-card"
          onClick={() => (user ? onOpenProfile() : onSignIn())}
          onKeyDown={(e) => e.key === 'Enter' && (user ? onOpenProfile() : onSignIn())}
        >
          <div className="cyber-profile-avatar-wrap">
            {myAvatar ? (
              <img src={myAvatar} alt="" className="cyber-profile-avatar" referrerPolicy="no-referrer" />
            ) : (
              <div className="cyber-profile-avatar fallback">
                {String(displayName).slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="cyber-online-dot" />
          </div>
          <div className="cyber-profile-info">
            <strong>
              {displayName} {isOwner && <Crown size={14} color="#facc15" style={{ verticalAlign: 'middle' }} />}
            </strong>
            <span>{email}</span>
          </div>
          <span className="cyber-profile-pill">
            <User size={13} />
            <span>ملفي الشخصي</span>
          </span>
        </div>
      </div>

      {/* 5. 4-Column Quick Action Neon Tiles */}
      <div className="cyber-grid-4">
        <button
          type="button"
          className="cyber-mini-tile tile-cyan"
          onClick={onOpenSupport}
        >
          <div className="mini-icon-glow cyan">
            <Headphones size={20} />
          </div>
          <strong>الدعم الفني</strong>
          <span>نحن هنا لمساعدتك</span>
        </button>

        <button
          type="button"
          className="cyber-mini-tile tile-sky"
          onClick={() => onOpenCommunity('study')}
        >
          <CornerBadge count={groupsUnread} />
          <div className="mini-icon-glow sky">
            <BookOpen size={20} />
          </div>
          <strong>غرف المذاكرة</strong>
          <span>شرح ومذاكرة</span>
        </button>

        <button
          type="button"
          className="cyber-mini-tile tile-violet"
          onClick={() => onOpenCommunity('gaming')}
        >
          <CornerBadge count={gamingUnread} />
          <div className="mini-icon-glow violet">
            <Gamepad2 size={20} />
          </div>
          <strong>ألعاب وترفيه</strong>
          <span>20 غرفة ألعاب</span>
        </button>

        <a
          href="/download.html"
          target="_blank"
          rel="noopener noreferrer"
          className="cyber-mini-tile tile-amber"
        >
          <div className="mini-icon-glow amber">
            <Smartphone size={20} />
          </div>
          <strong>تحميل التطبيق</strong>
          <span>أفضل تجربة</span>
        </a>
      </div>

      {/* 6. Gold VIP Banner with 3D-glow Crown + Upgrade Pill */}
      <div
        role="button"
        tabIndex={0}
        className="cyber-vip-banner"
        onClick={onOpenPricing}
        onKeyDown={(e) => e.key === 'Enter' && onOpenPricing()}
      >
        <span className="cyber-vip-crown">
          <Crown size={28} />
        </span>
        <div className="cyber-vip-text">
          <strong>احصل على النسخة المميزة الآن</strong>
          <span>مميزات أكثر .. تجربة أفضل</span>
        </div>
        <span className="cyber-vip-pill">
          <Crown size={14} />
          <span>ترقية الآن</span>
        </span>
      </div>

      {/* 7. Recent Activity Strip ("🔥 نشاطك الأخير") */}
      <div className="cyber-activity-box">
        <div className="cyber-activity-head">
          <span>🔥 نشاطك الأخير</span>
          <button type="button" className="cyber-activity-all" onClick={onOpenSidebar}>
            سجل المحادثات <ChevronLeft size={14} />
          </button>
        </div>
        <div className="cyber-activity-row">
          <button
            type="button"
            className="cyber-activity-chip"
            onClick={() => onOpenCommunity('friends')}
          >
            <CornerBadge count={friendsUnread} />
            <MessageCircle size={16} color="#c084fc" />
            <div>
              <strong>رسائل الأصدقاء</strong>
              <span>شات خاص</span>
            </div>
          </button>

          <button
            type="button"
            className="cyber-activity-chip"
            onClick={() => onOpenCommunity('groups')}
          >
            <CornerBadge count={groupsUnread} />
            <Users size={16} color="#34d399" />
            <div>
              <strong>الجروبات</strong>
              <span>مع صحابك</span>
            </div>
          </button>

          <button
            type="button"
            className="cyber-activity-chip"
            onClick={() => onOpenCommunity('gaming')}
          >
            <CornerBadge count={gamingUnread} />
            <Trophy size={16} color="#facc15" />
            <div>
              <strong>غرف الألعاب</strong>
              <span>تحديات لايف</span>
            </div>
          </button>
        </div>
      </div>

      <AdBannerSlot slotKey="home-dash" height={110} style={{ margin: '10px 14px 12px', width: 'auto' }} />

      {/* 8. Floating 5-Tab Neon Bottom Navigation Bar */}
      <nav className="cyber-bottom-nav nav-5" aria-label="التنقل الرئيسي">
        <button
          type="button"
          className="cyber-nav-item active"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <CornerBadge count={totalUnread} />
          <Home size={19} />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => onOpenCommunity('reels')}
        >
          <Compass size={19} />
          <span>استكشاف</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => onOpenCommunity('stores')}
        >
          <CornerBadge count={storesUnread} />
          <ShoppingBag size={19} />
          <span>المتاجر</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => onOpenCommunity('gaming')}
        >
          <CornerBadge count={gamingUnread} />
          <Gamepad2 size={19} />
          <span>الألعاب</span>
        </button>

        <button
          type="button"
          className="cyber-nav-item"
          onClick={() => (user ? onOpenProfile() : onSignIn())}
        >
          <User size={19} />
          <span>حسابي</span>
        </button>
      </nav>
    </div>
  );
}
