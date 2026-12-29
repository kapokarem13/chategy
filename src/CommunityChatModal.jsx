import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query
} from 'firebase/firestore';
import { Crown, LogIn, Send, Trash2, Users, X } from 'lucide-react';
import { db } from './firebase.js';

const ROOMS = [
  { id: 'general', label: 'الدردشة العامة 🌍' },
  { id: 'games', label: 'الجيمرز والألعاب 🎮' },
  { id: 'tech', label: 'البرمجة والـ AI 💻' }
];

const QUICK_EMOJIS = ['😂', '🔥', '❤️', '👑', '🎮', '🚀', '🇪🇬'];

function formatTime(ms) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function CommunityChatModal({ user, isOwner, onSignIn, onClose }) {
  const [activeRoom, setActiveRoom] = useState('general');
  const [allMessages, setAllMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!user) {
      setAllMessages([]);
      return undefined;
    }

    const q = query(
      collection(db, 'communityMessages'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .reverse();
        setAllMessages(rows);
        setErrorMsg('');
      },
      (err) => {
        console.error('Community chat error:', err);
        setErrorMsg('تعذر تحميل رسائل الشات الأونلاين دلوقتي، جرب تاني بعد لحظات.');
      }
    );

    return () => unsub();
  }, [user]);

  const roomMessages = useMemo(
    () => allMessages.filter((m) => m.room === activeRoom),
    [allMessages, activeRoom]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages.length, activeRoom]);

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!user || sending) return;
    const text = draft.trim().slice(0, 500);
    if (!text) return;

    setSending(true);
    setErrorMsg('');
    try {
      const safeName = String(user.displayName || 'مستخدم شات إيجي').trim().slice(0, 60) || 'مستخدم شات إيجي';
      const rawPhoto = String(user.photoURL || '').trim();
      const safePhoto = rawPhoto.startsWith('https://') && rawPhoto.length <= 512 ? rawPhoto : '';

      await addDoc(collection(db, 'communityMessages'), {
        senderId: user.uid,
        senderName: safeName,
        senderPhoto: safePhoto,
        isOwner: Boolean(isOwner),
        room: activeRoom,
        text,
        createdAt: Date.now()
      });
      setDraft('');
    } catch (err) {
      console.error('Send community msg error:', err);
      setErrorMsg('تعذر إرسال الرسالة دلوقتي. تأكد إنك مسجّل بحساب Google مفعّل.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId) => {
    try {
      await deleteDoc(doc(db, 'communityMessages', msgId));
    } catch (err) {
      console.error('Delete community msg error:', err);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal community-chat-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pricing-head">
          <div className="pricing-title">
            <Users size={20} color="#34d399" />
            <h3>شات المجتمع أونلاين</h3>
            <span className="community-live-pill">● أونلاين</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="community-rooms-bar">
          {ROOMS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`community-room-tab ${activeRoom === r.id ? 'active' : ''}`}
              onClick={() => setActiveRoom(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>

        {!user ? (
          <div className="community-guest-gate">
            <Users size={38} color="#34d399" />
            <h4>ادخل اتكلم مع مستخدمين شات إيجي لايف! 🌍💬</h4>
            <p>
              سجّل دخولك بحساب Google في ثانية واحدة عشان تدخل الشات الأونلاين وتتكلم مع كل الناس في مصر والعالم!
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onSignIn?.();
              }}
            >
              <LogIn size={16} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
              سجّل بحساب Google وادخل الشات
            </button>
          </div>
        ) : (
          <>
            <div className="community-messages-list">
              {roomMessages.length === 0 && !errorMsg && (
                <div className="community-empty">
                  لسه مفيش رسايل في الغرفة دي — ابعت أول رسالة وابدأ الكلام! 👋🔥
                </div>
              )}

              {roomMessages.map((m) => {
                const isMine = m.senderId === user.uid;
                const canDelete = isMine || isOwner;
                return (
                  <div
                    key={m.id}
                    className={`community-msg-row ${isMine ? 'mine' : ''} ${m.isOwner ? 'dev-msg' : ''}`}
                  >
                    {m.senderPhoto ? (
                      <img src={m.senderPhoto} alt="" className="community-avatar" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="community-avatar community-avatar-fallback">
                        {String(m.senderName || 'م').slice(0, 1)}
                      </div>
                    )}
                    <div className="community-bubble">
                      <div className="community-bubble-head">
                        <span className="community-sender-name">
                          {m.senderName}
                          {m.isOwner && (
                            <span className="community-dev-badge">
                              <Crown size={11} /> المطوّر
                            </span>
                          )}
                        </span>
                        <span className="community-time">{formatTime(m.createdAt)}</span>
                        {canDelete && (
                          <button
                            type="button"
                            className="community-del-btn"
                            title="حذف الرسالة"
                            onClick={() => handleDelete(m.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                      <div className="community-bubble-text">{m.text}</div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {errorMsg && <div className="community-error">{errorMsg}</div>}

            <div className="community-emoji-bar">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="community-emoji-btn"
                  onClick={() => setDraft((prev) => `${prev}${em}`)}
                >
                  {em}
                </button>
              ))}
            </div>

            <form className="community-composer" onSubmit={handleSend}>
              <input
                type="text"
                className="community-input"
                placeholder="اكتب رسالة للناس أونلاين..."
                value={draft}
                maxLength={500}
                onChange={(e) => setDraft(e.target.value)}
                disabled={sending}
              />
              <button
                type="submit"
                className="btn-primary community-send-btn"
                disabled={sending || !draft.trim()}
              >
                <Send size={15} />
                إرسال
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
