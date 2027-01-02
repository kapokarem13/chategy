import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bug,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Crown,
  Headphones,
  Heart,
  HelpCircle,
  Lightbulb,
  MessageCircle,
  MessageSquare,
  Send,
  Shield,
  Star
} from 'lucide-react';
import { db } from './firebase';

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

const QUICK_TOPICS = [
  { id: 'billing', label: 'مشكلة في الشحن', icon: CreditCard },
  { id: 'chat', label: 'مشكلة في الشات', icon: MessageSquare },
  { id: 'idea', label: 'اقتراح جديد', icon: Lightbulb }
];

const FAQ_ITEMS = [
  {
    q: 'إزاي أشحن كريدت أو أحصل على كريدت مجاني؟',
    a: 'افتح «احصل على النسخة المميزة» من الرئيسية — تقدر تشاهد فيديو إعلاني وتاخد +10 كريدت مجاناً بلا حدود، أو تشحن باقة كريدت فورية.'
  },
  {
    q: 'إزاي أغير صورة البروفايل بتاعتي؟',
    a: 'افتح «حسابي» من الشريط السفلي واضغط على علامة الكاميرا الزرقاء جنب صورتك، وهتظهر فوراً جنب كل رسايلك!'
  },
  {
    q: 'الريلز شغالة بدون نت إزاي؟',
    a: 'ادخل الريلز واختار فئة «بدون نت — OFFLINE» واضغط تحميل عشان تحفظ فيديوهات وتتفرج عليها في أي وقت بدون إنترنت.'
  }
];

export default function SupportModal({ user, isOwner, onClose, onSignIn }) {
  const [tickets, setTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState('');
  const [threadMsgs, setThreadMsgs] = useState([]);
  const [showFaq, setShowFaq] = useState(false);

  const [subject, setSubject] = useState('مشكلة في الشات');
  const [message, setMessage] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const threadEndRef = useRef(null);
  const msgInputRef = useRef(null);
  const ticketsRef = useRef(null);

  useEffect(() => {
    if (!user) {
      setTickets([]);
      return undefined;
    }
    const q = isOwner
      ? query(collection(db, 'supportTickets'), orderBy('updatedAt', 'desc'), limit(60))
      : query(
          collection(db, 'supportTickets'),
          where('ownerId', '==', user.uid),
          limit(30)
        );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        setTickets(list);
      },
      (err) => console.warn('Support tickets error:', err)
    );
    return () => unsub();
  }, [user, isOwner]);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || null;

  useEffect(() => {
    if (!user || !activeTicketId) {
      setThreadMsgs([]);
      return undefined;
    }
    const q = query(
      collection(db, 'supportTickets', activeTicketId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setThreadMsgs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => unsub();
  }, [user, activeTicketId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [threadMsgs.length]);

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!user) {
      onSignIn?.();
      return;
    }
    if (busy) return;
    const cleanMsg = message.trim().slice(0, 2000);
    const cleanSub = (subject.trim() || 'رسالة للدعم الفني').slice(0, 120);
    if (!cleanMsg) {
      setErrorMsg('اكتب رسالتك الأول عشان نقدر نساعدك.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    try {
      const now = Date.now();
      const safeName = String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';
      const safeEmail = String(user.email || '').trim().slice(0, 320);

      const ref = await addDoc(collection(db, 'supportTickets'), {
        ownerId: user.uid,
        userName: safeName,
        userEmail: safeEmail,
        subject: cleanSub,
        message: cleanMsg,
        status: 'open',
        adminReply: '',
        createdAt: now,
        updatedAt: now
      });

      setMessage('');
      setActiveTicketId(ref.id);
      setSuccessMsg('✅ رسالتك وصلت لفريق الدعم والمطوّر مباشرة وهنرد عليك هنا!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.warn('Create ticket error:', err);
      setErrorMsg('تعذر إرسال الرسالة دلوقتي — تأكد من تسجيل الدخول بحساب Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    const clean = replyDraft.trim().slice(0, 2000);
    if (!clean || !user || !activeTicket || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const now = Date.now();
      const safeName = isOwner
        ? 'كريم محمد (الدعم والمطوّر) 👑'
        : String(user.displayName || 'مستخدم ChatEGY').trim().slice(0, 60) || 'مستخدم';

      await addDoc(collection(db, 'supportTickets', activeTicket.id, 'messages'), {
        senderId: user.uid,
        senderName: safeName,
        isAdminReply: Boolean(isOwner),
        text: clean,
        createdAt: now
      });

      if (isOwner) {
        await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
          status: 'replied',
          adminReply: clean,
          updatedAt: now
        }).catch(() => {});
      }

      setReplyDraft('');
    } catch (err) {
      console.warn('Support reply error:', err);
      setErrorMsg('تعذر إرسال الرد دلوقتي.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!isOwner || !activeTicket) return;
    try {
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status: 'resolved',
        updatedAt: Date.now()
      });
    } catch {
      // ignore
    }
  };

  const focusComposerWithTopic = (topic) => {
    setSubject(topic);
    setShowFaq(false);
    setActiveTicketId('');
    setTimeout(() => msgInputRef.current?.focus(), 60);
  };

  return (
    <div className="modal-backdrop cyber-support-backdrop" onClick={onClose}>
      <div className="modal-card support-modal-card cyber-support-modal" dir="rtl" onClick={(e) => e.stopPropagation()}>
        {/* Top Bar */}
        <div className="sp-topbar">
          <span className="sp-circle-btn">
            <Headphones size={18} />
          </span>

          <div className="sp-title-center">
            <div className="sp-title-row">
              <h3>الدعم الفني</h3>
              <Headphones size={20} className="sp-title-ico" />
            </div>
            <span className="sp-title-brand">ChatEGY</span>
          </div>

          <button type="button" className="sp-circle-btn" onClick={onClose} aria-label="رجوع">
            <ArrowLeft size={18} />
          </button>
        </div>

        <div className="sp-scroll-body">
          {activeTicket ? (
            <div className="support-thread-view sp-thread-box">
              <div className="support-thread-head">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setActiveTicketId('')}
                >
                  ← كل التذاكر
                </button>
                <div className="support-thread-meta">
                  <strong>{activeTicket.subject}</strong>
                  <span>
                    {activeTicket.userName} {isOwner && activeTicket.userEmail ? `(${activeTicket.userEmail})` : ''}
                  </span>
                </div>
                {isOwner && activeTicket.status !== 'resolved' && (
                  <button
                    type="button"
                    className="community-match-action accept"
                    onClick={handleMarkResolved}
                  >
                    <CheckCircle2 size={13} /> تم الحل
                  </button>
                )}
              </div>

              <div className="support-thread-messages">
                <div className="support-msg user">
                  <div className="support-msg-head">
                    <strong>{activeTicket.userName}</strong>
                    <span>{formatTime(activeTicket.createdAt)}</span>
                  </div>
                  <p>{activeTicket.message}</p>
                </div>

                {threadMsgs.map((m) => (
                  <div key={m.id} className={`support-msg ${m.isAdminReply ? 'admin' : 'user'}`}>
                    <div className="support-msg-head">
                      <strong>
                        {m.isAdminReply && <Crown size={12} color="#facc15" style={{ verticalAlign: 'middle', marginLeft: 4 }} />}
                        {m.senderName}
                      </strong>
                      <span>{formatTime(m.createdAt)}</span>
                    </div>
                    <p>{m.text}</p>
                  </div>
                ))}
                <div ref={threadEndRef} />
              </div>

              <form className="community-composer" onSubmit={handleSendReply}>
                <input
                  type="text"
                  className="community-input"
                  placeholder={isOwner ? 'اكتب ردّك للمستخدم هنا...' : 'اكتب متابعة أو تفاصيل إضافية...'}
                  value={replyDraft}
                  maxLength={2000}
                  onChange={(e) => setReplyDraft(e.target.value)}
                />
                <button type="submit" className="community-send-btn" disabled={busy || !replyDraft.trim()}>
                  <Send size={16} />
                </button>
              </form>
            </div>
          ) : (
            <>
              {/* Hero Banner */}
              <div className="sp-hero-banner">
                <div className="sp-hero-headphones" aria-hidden="true">
                  <Headphones size={44} className="sp-hp-ico" />
                  <span className="sp-247-badge">24/7</span>
                </div>

                <div className="sp-hero-text">
                  <strong>
                    نحن هنا دائماً <span>لمساعدتك</span>
                  </strong>
                  <p>
                    فريق الدعم الفني في خدمتك <span>على مدار الساعة</span>
                  </p>
                </div>

                <div className="sp-hero-shield" aria-hidden="true">
                  <Crown size={20} color="#facc15" />
                  <div className="sp-shield-box">ChatEGY</div>
                </div>
              </div>

              {/* 2x2 Quick Action Cards */}
              <div className="sp-grid-2">
                <button
                  type="button"
                  className="sp-action-card"
                  onClick={() => focusComposerWithTopic('الإبلاغ عن مشكلة')}
                >
                  <span className="sp-card-ico red">
                    <Bug size={22} />
                  </span>
                  <div className="sp-card-text">
                    <strong>الإبلاغ عن مشكلة</strong>
                    <span>أخبرنا بالمشكلة وسيتم حلها بأسرع وقت</span>
                  </div>
                  <span className="sp-card-chev">
                    <ChevronLeft size={14} />
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-action-card"
                  onClick={() => setShowFaq((v) => !v)}
                >
                  <span className="sp-card-ico purple">
                    <HelpCircle size={22} />
                  </span>
                  <div className="sp-card-text">
                    <strong>الأسئلة الشائعة</strong>
                    <span>إجابات سريعة على أكثر الأسئلة شيوعاً</span>
                  </div>
                  <span className="sp-card-chev">
                    <ChevronLeft size={14} />
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-action-card"
                  onClick={() => {
                    if (tickets.length > 0) {
                      ticketsRef.current?.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      focusComposerWithTopic('دردشة مباشرة مع الدعم');
                    }
                  }}
                >
                  <span className="sp-card-ico violet">
                    <MessageCircle size={22} />
                  </span>
                  <div className="sp-card-text">
                    <strong>الدردشة المباشرة</strong>
                    <span>تحدث مع فريق الدعم الآن</span>
                  </div>
                  <span className="sp-card-chev">
                    <ChevronLeft size={14} />
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-action-card"
                  onClick={() => focusComposerWithTopic('أمان الحساب')}
                >
                  <span className="sp-card-ico sky">
                    <Shield size={22} />
                  </span>
                  <div className="sp-card-text">
                    <strong>أمان الحساب</strong>
                    <span>مساعدة في حماية حسابك</span>
                  </div>
                  <span className="sp-card-chev">
                    <ChevronLeft size={14} />
                  </span>
                </button>
              </div>

              {/* Expandable FAQ */}
              {showFaq && (
                <div className="sp-faq-box">
                  {FAQ_ITEMS.map((item, idx) => (
                    <div key={idx} className="sp-faq-item">
                      <strong>❓ {item.q}</strong>
                      <p>{item.a}</p>
                    </div>
                  ))}
                </div>
              )}

              {successMsg && <div className="community-notice">{successMsg}</div>}
              {errorMsg && <div className="community-error">{errorMsg}</div>}

              {/* Direct Contact Form Box ("تواصل معنا مباشرة") */}
              <form className="sp-contact-box" onSubmit={handleCreateTicket}>
                <div className="sp-contact-head">
                  <h4>
                    <Send size={17} color="#e879f9" /> تواصل معنا مباشرة
                  </h4>
                  <span>اكتب رسالتك وسنرد عليك في أقرب وقت ممكن</span>
                </div>

                <textarea
                  ref={msgInputRef}
                  className="sp-textarea"
                  rows={3}
                  placeholder="اكتب رسالتك هنا..."
                  value={message}
                  maxLength={2000}
                  onChange={(e) => setMessage(e.target.value)}
                />

                <div className="sp-topics-row">
                  {QUICK_TOPICS.map((t) => {
                    const Icon = t.icon;
                    const active = subject === t.label;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`sp-topic-pill ${active ? 'active' : ''}`}
                        onClick={() => setSubject(t.label)}
                      >
                        <Icon size={13} />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button type="submit" className="sp-submit-btn" disabled={busy}>
                  <Send size={16} />
                  <span>{busy ? 'جاري الإرسال...' : user ? 'إرسال الرسالة' : 'سجّل بحساب Google وأرسل'}</span>
                </button>
              </form>

              {/* Tickets List (Admin sees all user tickets; user sees their own tickets) */}
              {user && tickets.length > 0 && (
                <div ref={ticketsRef} className="sp-tickets-section">
                  <div className="sp-tickets-head">
                    <strong>
                      {isOwner
                        ? `👑 صندوق تذاكر المستخدمين (${tickets.length})`
                        : `📩 تذاكرك السابقة (${tickets.length})`}
                    </strong>
                  </div>
                  <div className="support-ticket-list">
                    {tickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`support-ticket-row sp-ticket-item status-${t.status}`}
                        onClick={() => setActiveTicketId(t.id)}
                      >
                        <div className="support-ticket-top">
                          <strong>{t.subject}</strong>
                          <span className={`support-status-pill ${t.status}`}>
                            {t.status === 'resolved' ? 'تم الحل ✅' : t.status === 'replied' ? 'تم الرد 💬' : 'قيد المراجعة ⏳'}
                          </span>
                        </div>
                        <p className="support-ticket-preview">{t.message}</p>
                        <div className="support-ticket-foot">
                          <span>{isOwner ? `${t.userName} (${t.userEmail})` : 'اضغط لفتح المحادثة'}</span>
                          <span>{formatTime(t.updatedAt || t.createdAt)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Important Info 3-Column Card ("👑 معلومات مهمة") */}
              <div className="sp-info-box">
                <div className="sp-info-title">
                  <Crown size={17} color="#facc15" />
                  <span>معلومات مهمة</span>
                </div>
                <div className="sp-info-grid">
                  <div className="sp-info-tile">
                    <Star size={19} color="#facc15" />
                    <strong>فريق محترف</strong>
                    <span>لخدمتك دائماً</span>
                  </div>
                  <div className="sp-info-tile">
                    <CheckCircle2 size={19} color="#4ade80" />
                    <strong>الدعم متوفر</strong>
                    <span>24 / 7</span>
                  </div>
                  <div className="sp-info-tile">
                    <Clock size={19} color="#c084fc" />
                    <strong>وقت الرد</strong>
                    <span>خلال دقائق</span>
                  </div>
                </div>
              </div>

              {/* Footer Pill */}
              <div className="sp-footer-pill">
                <Heart size={15} color="#fb7185" fill="#fb7185" />
                <span>
                  مع <strong style={{ color: '#fde047' }}>ChatEGY</strong> ... دائماً في صفك
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
