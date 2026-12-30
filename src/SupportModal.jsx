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
  CheckCircle2,
  Crown,
  Headphones,
  MessageSquare,
  Plus,
  Send,
  X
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

export default function SupportModal({ user, isOwner, onClose, onSignIn }) {
  const [tickets, setTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState('');
  const [threadMsgs, setThreadMsgs] = useState([]);
  const [showNewForm, setShowNewForm] = useState(false);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const threadEndRef = useRef(null);

  // Subscribe to tickets (Karim/Admin sees ALL tickets; regular users see their own tickets!)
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

  // Subscribe to 2-way messages inside active ticket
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
    if (!user || busy) return;
    const cleanSub = subject.trim().slice(0, 120);
    const cleanMsg = message.trim().slice(0, 2000);
    if (!cleanSub || !cleanMsg) {
      setErrorMsg('اكتب عنوان المشكلة وتفاصيلها الأول.');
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

      setSubject('');
      setMessage('');
      setShowNewForm(false);
      setActiveTicketId(ref.id);
      setSuccessMsg('✅ رسالتك وصلت للمطوّر مباشرة وهيرد عليك هنا في أقرب وقت!');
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card support-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Headphones size={20} color="#34d399" />
            <h3>{isOwner ? '🎧 صندوق شكاوى ودعم المستخدمين (لوحة المطوّر)' : '🎧 الدعم الفني — تواصل مع المطوّر'}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        {!user ? (
          <div className="community-guest-gate" style={{ padding: 28 }}>
            <Headphones size={40} color="#34d399" />
            <h4>سجّل دخولك عشان تتواصل مع الدعم 🎧</h4>
            <p>أول ما تسجّل بحساب Google هتقدر تبعت أي مشكلة وتوصّل مباشرة للمطوّر ويرد عليك في نفس الشات!</p>
            <button type="button" className="btn-primary" onClick={() => onSignIn?.()}>
              تسجيل الدخول بحساب Google
            </button>
          </div>
        ) : (
          <div className="support-body">
            <div className="support-top-bar">
              {!isOwner && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setShowNewForm((v) => !v);
                    setActiveTicketId('');
                  }}
                >
                  <Plus size={15} />
                  {showNewForm ? 'عرض تذاكري' : 'بعت مشكلة جديدة 📩'}
                </button>
              )}
              <span className="support-count-badge">
                {isOwner ? `إجمالي التذاكر: ${tickets.length}` : `رسائلك للدعم: ${tickets.length}`}
              </span>
            </div>

            {successMsg && <div className="community-notice">{successMsg}</div>}
            {errorMsg && <div className="community-error">{errorMsg}</div>}

            {showNewForm && !isOwner ? (
              <form className="support-new-form" onSubmit={handleCreateTicket}>
                <label>عنوان المشكلة</label>
                <input
                  type="text"
                  className="community-input"
                  placeholder="مثلاً: مشكلة في المايك أو شحن الكريديت..."
                  value={subject}
                  maxLength={120}
                  onChange={(e) => setSubject(e.target.value)}
                />
                <label>اشرح المشكلة بالتفصيل</label>
                <textarea
                  className="community-input support-textarea"
                  placeholder="اكتب كل التفاصيل هنا عشان المطوّر يحلها لك بأسرع وقت..."
                  rows={4}
                  value={message}
                  maxLength={2000}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <button type="submit" className="btn-primary" disabled={busy || !subject.trim() || !message.trim()}>
                  <Send size={15} />
                  {busy ? 'جاري الإرسال...' : 'إرسال للمطوّر مباشرة 📩'}
                </button>
              </form>
            ) : activeTicket ? (
              <div className="support-thread-view">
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
                    <button type="button" className="community-match-action accept" onClick={handleMarkResolved}>
                      <CheckCircle2 size={13} /> تم الحل
                    </button>
                  )}
                </div>

                <div className="support-thread-messages">
                  <div className="support-msg-item user-origin">
                    <div className="support-msg-head">
                      <strong>{activeTicket.userName}</strong>
                      <span>{formatTime(activeTicket.createdAt)}</span>
                    </div>
                    <p>{activeTicket.message}</p>
                  </div>

                  {threadMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`support-msg-item ${m.isAdminReply ? 'admin-reply' : 'user-origin'}`}
                    >
                      <div className="support-msg-head">
                        <strong>
                          {m.isAdminReply && <Crown size={12} style={{ marginLeft: 4 }} />}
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
                    placeholder={isOwner ? 'اكتب ردك للمستخدم هنا...' : 'اكتب رد أو متابعة للمطوّر...'}
                    value={replyDraft}
                    maxLength={2000}
                    onChange={(e) => setReplyDraft(e.target.value)}
                  />
                  <button type="submit" className="btn-primary" disabled={busy || !replyDraft.trim()}>
                    <Send size={15} />
                    إرسال
                  </button>
                </form>
              </div>
            ) : (
              <div className="support-tickets-list">
                {tickets.length === 0 ? (
                  <div className="community-empty">
                    {isOwner
                      ? 'مفيش شكاوى أو رسائل دعم حالياً 🎉'
                      : 'مفيش تذاكر دعم لسه — اضغط "بعت مشكلة جديدة 📩" عشان تتواصل مع المطوّر!'}
                  </div>
                ) : (
                  tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="support-ticket-card"
                      onClick={() => setActiveTicketId(t.id)}
                    >
                      <div className="support-ticket-top">
                        <strong>
                          <MessageSquare size={14} style={{ verticalAlign: 'middle', marginLeft: 5 }} />
                          {t.subject}
                        </strong>
                        <span className={`support-status-pill ${t.status}`}>
                          {t.status === 'resolved'
                            ? 'تم الحل ✅'
                            : t.status === 'replied'
                              ? 'تم الرد 🟢'
                              : 'جديدة 🟡'}
                        </span>
                      </div>
                      <p className="support-ticket-preview">{t.message.slice(0, 120)}</p>
                      <div className="support-ticket-foot">
                        <span>{isOwner ? `${t.userName} • ${t.userEmail}` : 'تواصل مباشر مع المطوّر'}</span>
                        <span>{formatTime(t.updatedAt || t.createdAt)}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
