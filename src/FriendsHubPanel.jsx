import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  MessageSquare,
  MoreVertical,
  Phone,
  Search,
  Send,
  Star,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { formatUnreadBadge } from './unreadTracker';

function formatRelativeTime(ts) {
  if (!ts) return 'متصل الآن';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 2) return 'متصل الآن';
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} ساعة`;
  return `منذ ${Math.floor(diffHr / 24)} يوم`;
}

export default function FriendsHubPanel({
  user,
  friendChats = [],
  incomingRequests = [],
  friendLastMsgs = {},
  unreadByFriend = {},
  avatarsByUid = {},
  onlineByUid = {},
  suggestedUsers = [],
  onOpenChat,
  onViewProfile,
  onAcceptRequest,
  onRejectRequest,
  onSendFriendRequest,
  onBack
}) {
  const [tab, setTab] = useState('friends'); // 'friends' | 'requests' | 'suggested'
  const [search, setSearch] = useState('');
  const [inviteNotice, setInviteNotice] = useState('');
  const [sentUids, setSentUids] = useState({});

  const handleInvite = async () => {
    const shareUrl = 'https://chategy.vercel.app';
    const shareText = `تعال اتكلم معايا على تطبيق ChatEGY (شات إيجي) — شات، ريلز، وألعاب لايف! 🔥\n${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ChatEGY — شات إيجي', text: shareText, url: shareUrl });
        return;
      }
      await navigator.clipboard?.writeText(shareText);
      setInviteNotice('تم نسخ رابط الدعوة! ابعته لأصحابك 🚀');
      setTimeout(() => setInviteNotice(''), 2600);
    } catch {
      setInviteNotice('شارك الرابط: chategy.vercel.app');
      setTimeout(() => setInviteNotice(''), 2600);
    }
  };

  const sortedFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    return friendChats
      .slice()
      .sort(
        (a, b) =>
          (friendLastMsgs[b.id]?.createdAt || b.createdAt || 0) -
          (friendLastMsgs[a.id]?.createdAt || a.createdAt || 0)
      )
      .filter((fc) => {
        if (!q) return true;
        const otherId = fc.participantIds?.find((id) => id !== user?.uid);
        const name = String(fc.participantNames?.[otherId] || '').toLowerCase();
        const lastTxt = String(friendLastMsgs[fc.id]?.text || '').toLowerCase();
        return name.includes(q) || lastTxt.includes(q);
      });
  }, [friendChats, friendLastMsgs, search, user?.uid]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return incomingRequests;
    return incomingRequests.filter((r) => String(r.fromName || '').toLowerCase().includes(q));
  }, [incomingRequests, search]);

  const filteredSuggested = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suggestedUsers;
    return suggestedUsers.filter((u) => String(u.name || '').toLowerCase().includes(q));
  }, [suggestedUsers, search]);

  return (
    <div className="friends-hub-page" dir="rtl">
      {/* Top Bar */}
      <div className="fh-topbar">
        <button type="button" className="fh-circle-btn" onClick={onBack} title="رجوع">
          <ArrowRight size={20} />
        </button>

        <div className="fh-title-center">
          <div className="fh-title-row">
            <h2>الأصدقاء</h2>
            <Users size={22} className="fh-title-ico" />
          </div>
          <span>
            معاً .. في عالم <strong className="fh-brand-pink">ChatEGY</strong>
          </span>
        </div>

        <button
          type="button"
          className="fh-circle-btn glow"
          onClick={() => setTab('suggested')}
          title="إضافة أصدقاء جدد"
        >
          <UserPlus size={18} />
        </button>
      </div>

      <div className="fh-scroll-body">
        {/* 3 Filter Tabs */}
        <div className="fh-tabs-row">
          <button
            type="button"
            className={`fh-tab-pill ${tab === 'friends' ? 'active' : ''}`}
            onClick={() => setTab('friends')}
          >
            <Users size={15} />
            <span>قائمة أصدقائك ({friendChats.length})</span>
          </button>

          <button
            type="button"
            className={`fh-tab-pill ${tab === 'requests' ? 'active' : ''}`}
            onClick={() => setTab('requests')}
          >
            {incomingRequests.length > 0 && (
              <span className="fh-tab-badge">{formatUnreadBadge(incomingRequests.length)}</span>
            )}
            <UserPlus size={15} />
            <span>طلبات الصداقة</span>
          </button>

          <button
            type="button"
            className={`fh-tab-pill ${tab === 'suggested' ? 'active' : ''}`}
            onClick={() => setTab('suggested')}
          >
            <Star size={15} />
            <span>المقترحين</span>
          </button>
        </div>

        {/* Neon Search Input */}
        <div className="fh-search-box">
          <Search size={17} className="fh-search-ico" />
          <input
            type="text"
            className="fh-search-input"
            placeholder="ابحث عن صديق .. اسمه أو رسالته"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="fh-search-clear" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>

        {/* Neon Invite Friends Banner */}
        <div className="fh-invite-banner">
          <div className="fh-invite-right">
            <div className="fh-invite-emblem">
              <Users size={26} />
              <span className="fh-invite-plus">+</span>
            </div>
            <div className="fh-invite-text">
              <strong>أضف أصدقاء جدد</strong>
              <span>واستمتع بمزيد من المتعة في ChatEGY</span>
            </div>
          </div>

          <button type="button" className="fh-invite-btn" onClick={handleInvite}>
            <Send size={13} />
            <span>دعوة الأصدقاء</span>
          </button>
        </div>

        {inviteNotice && <div className="fh-invite-notice">{inviteNotice}</div>}

        {/* TAB 1: Friends List */}
        {tab === 'friends' && (
          <>
            <div className="fh-section-label">
              <span className="fh-green-dot" />
              <span>أصدقائك ({sortedFriends.length})</span>
            </div>

            {sortedFriends.length > 0 ? (
              <div className="fh-list">
                {sortedFriends.map((fc) => {
                  const otherId = fc.participantIds?.find((id) => id !== user?.uid);
                  const otherName = fc.participantNames?.[otherId] || 'صديق';
                  const last = friendLastMsgs[fc.id];
                  const unreadN = Number(unreadByFriend[fc.id] || 0);
                  const isOnline = Boolean(otherId && onlineByUid[otherId]);
                  const relTime = last?.createdAt ? formatRelativeTime(last.createdAt) : 'غير متصل';
                  const avatar = avatarsByUid[otherId] || '';

                  return (
                    <div
                      key={fc.id}
                      className={`fh-friend-card ${unreadN > 0 ? 'has-unread' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenChat?.(fc.id)}
                      onKeyDown={(e) => e.key === 'Enter' && onOpenChat?.(fc.id)}
                    >
                      <div className="fh-friend-right">
                        <button
                          type="button"
                          className="fh-avatar-wrap"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (otherId) onViewProfile?.({ uid: otherId, name: otherName, photo: avatar });
                          }}
                          title={`عرض بروفايل ${otherName}`}
                        >
                          {avatar ? (
                            <img src={avatar} alt="" className="fh-avatar-img" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="fh-avatar-fallback">{String(otherName).slice(0, 1)}</div>
                          )}
                          {isOnline && <span className="fh-online-dot" />}
                        </button>

                        <div className="fh-friend-info">
                          <div className="fh-friend-name-row">
                            <strong>{otherName}</strong>
                            {unreadN > 0 && (
                              <span className="fh-unread-pill">{formatUnreadBadge(unreadN)}</span>
                            )}
                          </div>
                          <span className={`fh-friend-status ${isOnline && !last?.text ? 'online' : ''}`}>
                            {!isOnline && !last?.text && <Clock size={11} />}
                            {last?.text
                              ? `${last.senderId === user?.uid ? 'أنت: ' : ''}${last.text.slice(0, 36)}`
                              : isOnline
                                ? 'متصل الآن'
                                : relTime}
                          </span>
                        </div>
                      </div>

                      <div className="fh-friend-actions">
                        <button
                          type="button"
                          className="fh-action-circle"
                          title="مكالمة"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenChat?.(fc.id);
                          }}
                        >
                          <Phone size={15} />
                        </button>
                        <button
                          type="button"
                          className="fh-action-circle"
                          title="رسالة"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenChat?.(fc.id);
                          }}
                        >
                          <MessageSquare size={15} />
                        </button>
                        <button
                          type="button"
                          className="fh-dots-btn"
                          title="عرض الملف الشخصي"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (otherId) onViewProfile?.({ uid: otherId, name: otherName, photo: avatar });
                          }}
                        >
                          <MoreVertical size={17} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="fh-empty-state">
                <div className="fh-empty-icon">
                  <Users size={52} />
                </div>
                <h4>لم تقم بإضافة أصدقاء بعد</h4>
                <p>ابدأ الآن وأضف أصدقاء جدد إلى حسابك</p>
                <button type="button" className="fh-empty-cta" onClick={handleInvite}>
                  <Send size={15} />
                  <span>دعوة الأصدقاء</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* TAB 2: Incoming Friend Requests */}
        {tab === 'requests' && (
          <div className="fh-list">
            {filteredRequests.length > 0 ? (
              filteredRequests.map((req) => (
                <div key={req.id} className="fh-friend-card">
                  <div className="fh-friend-right">
                    <div className="fh-avatar-wrap">
                      {avatarsByUid[req.fromUid] ? (
                        <img src={avatarsByUid[req.fromUid]} alt="" className="fh-avatar-img" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="fh-avatar-fallback">{String(req.fromName || 'م').slice(0, 1)}</div>
                      )}
                    </div>
                    <div className="fh-friend-info">
                      <strong>{req.fromName}</strong>
                      <span className="fh-friend-status online">عايز يضيفك كصديق</span>
                    </div>
                  </div>
                  <div className="fh-req-actions">
                    <button
                      type="button"
                      className="fh-req-btn accept"
                      onClick={() => onAcceptRequest?.(req)}
                    >
                      <Check size={14} /> قبول
                    </button>
                    <button
                      type="button"
                      className="fh-req-btn reject"
                      onClick={() => onRejectRequest?.(req)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="fh-empty-state">
                <div className="fh-empty-icon">
                  <UserPlus size={46} />
                </div>
                <h4>مفيش طلبات صداقة جديدة دلوقتي</h4>
                <p>لما حد يبعتلك طلب صداقة هيظهرلك هنا فوراً</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Suggested People from Community */}
        {tab === 'suggested' && (
          <div className="fh-list">
            {filteredSuggested.length > 0 ? (
              filteredSuggested.map((u) => {
                const avatar = avatarsByUid[u.uid] || u.photo || '';
                const alreadySent = Boolean(sentUids[u.uid]);
                return (
                  <div key={u.uid} className="fh-friend-card">
                    <div className="fh-friend-right">
                      <button
                        type="button"
                        className="fh-avatar-wrap"
                        onClick={() => onViewProfile?.({ uid: u.uid, name: u.name, photo: avatar })}
                      >
                        {avatar ? (
                          <img src={avatar} alt="" className="fh-avatar-img" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="fh-avatar-fallback">{String(u.name || 'م').slice(0, 1)}</div>
                        )}
                      </button>
                      <div className="fh-friend-info">
                        <strong>{u.name}</strong>
                        <span className="fh-friend-status">نشط في مجتمع ChatEGY</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="fh-req-btn accept"
                      disabled={alreadySent}
                      onClick={() => {
                        setSentUids((prev) => ({ ...prev, [u.uid]: true }));
                        onSendFriendRequest?.(u.uid, u.name);
                      }}
                    >
                      <UserPlus size={14} /> {alreadySent ? 'تم الإرسال ✓' : 'إضافة'}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="fh-empty-state">
                <div className="fh-empty-icon">
                  <Star size={46} />
                </div>
                <h4>مفيش مقترحين جدد حالياً</h4>
                <p>ادخل الشات العام أو شارك رابط الدعوة مع صحابك!</p>
                <button type="button" className="fh-empty-cta" onClick={handleInvite}>
                  <Send size={15} />
                  <span>دعوة الأصدقاء</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
