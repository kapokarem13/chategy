import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  ArrowRight,
  Bot,
  Crown,
  Gamepad2,
  Globe,
  LogIn,
  RefreshCw,
  Send,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { db } from './firebase.js';

const GAMING_ROOMS = [
  { id: 'gta5', label: 'GTA 5 🚗' },
  { id: 'fortnite', label: 'فورتنايت 🔫' },
  { id: 'rocket', label: 'روكيت ليج ⚽🚗' },
  { id: 'efootball', label: 'إيفوتبول ⚽' },
  { id: 'fifa', label: 'فيفا 🏆' },
  { id: 'pubg', label: 'ببجي موبايل 🪂' },
  { id: 'roblox', label: 'روبلوكس 🧱' }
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

export default function CommunityChatModal({ user, isOwner, buildApiHeaders, onSignIn, onClose }) {
  // section: 'public' | 'match' | 'gaming'
  const [section, setSection] = useState('public');
  const [gamingRoom, setGamingRoom] = useState('gta5');
  const [allPublicMsgs, setAllPublicMsgs] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 1v1 Matchmaking state
  const [matchStatus, setMatchStatus] = useState('idle'); // idle | searching | matched
  const [activeMatchId, setActiveMatchId] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [privateMsgs, setPrivateMsgs] = useState([]);

  const bottomRef = useRef(null);
  const queueUnsubRef = useRef(null);
  const matchMsgsUnsubRef = useRef(null);
  const matchDocUnsubRef = useRef(null);

  const activePublicRoomId = section === 'gaming' ? gamingRoom : 'general';
  const activeRoomLabel =
    section === 'match'
      ? `شات ثنائي مع ${partnerName || 'شخص عشوائي'}`
      : section === 'gaming'
      ? GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || 'غرفة الجيمنج'
      : 'الدردشة العامة 🌍';

  // Subscribe to Public + Gaming rooms
  useEffect(() => {
    if (!user) {
      setAllPublicMsgs([]);
      return undefined;
    }

    const q = query(
      collection(db, 'communityMessages'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .reverse();
        setAllPublicMsgs(rows);
        setErrorMsg('');
      },
      (err) => {
        console.error('Community chat error:', err);
        setErrorMsg('تعذر تحميل رسائل الشات الأونلاين دلوقتي.');
      }
    );

    return () => unsub();
  }, [user]);

  const cleanupQueue = async () => {
    if (queueUnsubRef.current) {
      queueUnsubRef.current();
      queueUnsubRef.current = null;
    }
    if (user?.uid) {
      try {
        await deleteDoc(doc(db, 'matchQueue', user.uid));
      } catch {
        // Ignore if already deleted
      }
    }
  };

  const cleanupMatchListeners = () => {
    if (matchMsgsUnsubRef.current) {
      matchMsgsUnsubRef.current();
      matchMsgsUnsubRef.current = null;
    }
    if (matchDocUnsubRef.current) {
      matchDocUnsubRef.current();
      matchDocUnsubRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupQueue();
      cleanupMatchListeners();
    };
  }, []);

  // Subscribe to active 1v1 private match messages
  useEffect(() => {
    cleanupMatchListeners();
    if (!user || !activeMatchId) {
      setPrivateMsgs([]);
      return undefined;
    }

    const matchRef = doc(db, 'privateMatches', activeMatchId);
    matchDocUnsubRef.current = onSnapshot(matchRef, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const names = d.participantNames || {};
      const otherUid = (d.participantIds || []).find((id) => id !== user.uid);
      if (otherUid && names[otherUid]) {
        setPartnerName(names[otherUid]);
      }
      if (d.status === 'ended') {
        setErrorMsg('الشخص التاني خرج من الشات. اضغط "دور على حد تاني" عشان تدخل مع حد جديد!');
      }
    });

    const msgsQ = query(
      collection(db, 'privateMatches', activeMatchId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    matchMsgsUnsubRef.current = onSnapshot(
      msgsQ,
      (snap) => {
        setPrivateMsgs(snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse());
      },
      (err) => {
        console.error('Private match messages error:', err);
      }
    );

    return () => cleanupMatchListeners();
  }, [user, activeMatchId]);

  const displayedMessages = useMemo(() => {
    if (section === 'match') return privateMsgs;
    return allPublicMsgs.filter((m) => m.room === activePublicRoomId);
  }, [section, privateMsgs, allPublicMsgs, activePublicRoomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedMessages.length, section, gamingRoom, activeMatchId]);

  const getSafeUserMeta = () => {
    const safeName =
      String(user?.displayName || 'مستخدم شات إيجي').trim().slice(0, 60) || 'مستخدم شات إيجي';
    const rawPhoto = String(user?.photoURL || '').trim();
    const safePhoto = rawPhoto.startsWith('https://') && rawPhoto.length <= 512 ? rawPhoto : '';
    return { safeName, safePhoto };
  };

  // Start 1v1 Random Matchmaking!
  const startMatchmaking = async () => {
    if (!user) return;
    setErrorMsg('');
    setActiveMatchId('');
    setPartnerName('');
    setPrivateMsgs([]);
    setMatchStatus('searching');

    await cleanupQueue();
    const { safeName } = getSafeUserMeta();
    const now = Date.now();

    try {
      // Look for another waiting user (active within last 2 minutes)
      const q = query(
        collection(db, 'matchQueue'),
        where('status', '==', 'waiting'),
        limit(15)
      );
      const snap = await getDocs(q);
      const candidate = snap.docs.find((d) => {
        const data = d.data();
        return d.id !== user.uid && now - (data.createdAt || 0) < 120000;
      });

      if (candidate) {
        const otherUid = candidate.id;
        const otherName = String(candidate.data()?.displayName || 'مستخدم أونلاين').slice(0, 60);
        const matchDoc = await addDoc(collection(db, 'privateMatches'), {
          participantIds: [otherUid, user.uid],
          participantNames: { [otherUid]: otherName, [user.uid]: safeName },
          status: 'active',
          createdAt: Date.now()
        });

        await updateDoc(doc(db, 'matchQueue', otherUid), {
          status: 'matched',
          matchedByUid: user.uid,
          matchedByName: safeName,
          matchId: matchDoc.id,
          updatedAt: Math.max(Date.now(), Number(candidate.data()?.createdAt) || 0)
        });

        setPartnerName(otherName);
        setActiveMatchId(matchDoc.id);
        setMatchStatus('matched');
        return;
      }

      // Otherwise wait in queue until someone else pairs with us!
      const myQueueRef = doc(db, 'matchQueue', user.uid);
      await setDoc(myQueueRef, {
        uid: user.uid,
        displayName: safeName,
        status: 'waiting',
        matchedByUid: '',
        matchedByName: '',
        matchId: '',
        createdAt: now,
        updatedAt: now
      });

      queueUnsubRef.current = onSnapshot(myQueueRef, async (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        if (data.status === 'matched' && data.matchId) {
          setPartnerName(data.matchedByName || 'شخص عشوائي');
          setActiveMatchId(data.matchId);
          setMatchStatus('matched');
          await cleanupQueue();
        }
      });
    } catch (err) {
      console.error('Matchmaking error:', err);
      setMatchStatus('idle');
      setErrorMsg('تعذر بدء البحث عن ماتش دلوقتي، جرب تاني بعد لحظات.');
    }
  };

  const leaveMatch = async (findNext = false) => {
    const oldMatchId = activeMatchId;
    await cleanupQueue();
    cleanupMatchListeners();
    setActiveMatchId('');
    setPartnerName('');
    setPrivateMsgs([]);
    setMatchStatus('idle');
    setErrorMsg('');

    if (oldMatchId && user) {
      try {
        await updateDoc(doc(db, 'privateMatches', oldMatchId), { status: 'ended' });
      } catch {
        // Ignore if already ended
      }
    }
    if (findNext) {
      startMatchmaking();
    }
  };

  // Post a message (user OR summoned AI!) into either Public/Gaming room or 1v1 Private Match
  const postMessageToRoom = async ({ text, isAi = false }) => {
    const { safeName, safePhoto } = getSafeUserMeta();
    const payload = {
      senderId: user.uid,
      senderName: isAi ? 'شات إيجي AI 🤖' : safeName,
      senderPhoto: isAi ? '' : safePhoto,
      isOwner: isAi ? false : Boolean(isOwner),
      isAi: Boolean(isAi),
      text: String(text || '').trim().slice(0, 500),
      createdAt: Date.now()
    };

    if (section === 'match') {
      if (!activeMatchId) return;
      await addDoc(collection(db, 'privateMatches', activeMatchId, 'messages'), payload);
    } else {
      await addDoc(collection(db, 'communityMessages'), {
        ...payload,
        room: activePublicRoomId
      });
    }
  };

  const summonAiInRoom = async (customPrompt = '') => {
    if (!user || aiBusy) return;
    if (section === 'match' && !activeMatchId) return;
    setAiBusy(true);
    setErrorMsg('');
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/community-ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: customPrompt,
          roomLabel: activeRoomLabel,
          recentMessages: displayedMessages.slice(-6).map((m) => ({
            senderName: m.senderName,
            text: m.text
          }))
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.reply) {
        setErrorMsg(data?.error || 'تعذر استدعاء شات إيجي دلوقتي.');
        return;
      }
      await postMessageToRoom({ text: data.reply, isAi: true });
    } catch (err) {
      console.error('Summon AI error:', err);
      setErrorMsg('حصلت مشكلة أثناء استدعاء شات إيجي.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!user || sending) return;
    if (section === 'match' && !activeMatchId) return;
    const text = draft.trim().slice(0, 500);
    if (!text) return;

    setSending(true);
    setErrorMsg('');
    try {
      await postMessageToRoom({ text, isAi: false });
      setDraft('');

      // Auto-summon ChatEGY AI if the user mentioned @شات إيجي or @ai!
      if (/(?:@شات\s*ايجي|@شات\s*إيجي|@ai|@chategy|يا\s*شات\s*ايجي|يا\s*شات\s*إيجي)/i.test(text)) {
        summonAiInRoom(text);
      }
    } catch (err) {
      console.error('Send community msg error:', err);
      setErrorMsg('تعذر إرسال الرسالة دلوقتي. تأكد إنك مسجّل بحساب Google مفعّل.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId) => {
    try {
      if (section === 'match' && activeMatchId) {
        await deleteDoc(doc(db, 'privateMatches', activeMatchId, 'messages', msgId));
      } else {
        await deleteDoc(doc(db, 'communityMessages', msgId));
      }
    } catch (err) {
      console.error('Delete msg error:', err);
    }
  };

  const renderMessagesArea = () => (
    <>
      <div className="community-messages-list">
        {displayedMessages.length === 0 && !errorMsg && (
          <div className="community-empty">
            {section === 'match'
              ? `اتوصلت مع ${partnerName || 'صاحبك الجديد'}! 🎉 ابعت أول رسالة أو اضغط "استدعاء شات إيجي 🤖" يدخل يهزّر معاكم!`
              : `لسه مفيش رسايل في ${activeRoomLabel} — ابعت أول رسالة أو استدعي شات إيجي 🤖🔥`}
          </div>
        )}

        {displayedMessages.map((m) => {
          const isMine = !m.isAi && m.senderId === user.uid;
          const canDelete = m.senderId === user.uid || isOwner;
          return (
            <div
              key={m.id}
              className={`community-msg-row ${isMine ? 'mine' : ''} ${m.isOwner ? 'dev-msg' : ''} ${m.isAi ? 'ai-msg' : ''}`}
            >
              {m.isAi ? (
                <div className="community-avatar community-avatar-ai">
                  <Bot size={16} />
                </div>
              ) : m.senderPhoto ? (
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
                    {m.isOwner && !m.isAi && (
                      <span className="community-dev-badge">
                        <Crown size={11} /> المطوّر
                      </span>
                    )}
                    {m.isAi && (
                      <span className="community-ai-badge">
                        <Sparkles size={10} /> ذكاء اصطناعي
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
        <button
          type="button"
          className="community-summon-ai-btn"
          disabled={aiBusy}
          onClick={() => summonAiInRoom(draft.trim())}
          title="استدعي شات إيجي يرد معاكم في الشات"
        >
          <Bot size={14} />
          {aiBusy ? 'شات إيجي بيكتب...' : 'استدعاء شات إيجي 🤖'}
        </button>
      </div>

      <form className="community-composer" onSubmit={handleSend}>
        <input
          type="text"
          className="community-input"
          placeholder="اكتب رسالة (أو اكتب @شات إيجي عشان يرد معاكم)..."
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
  );

  const activeRoomTitle =
    section === 'public'
      ? '🌍 الشات العام — كل الناس أونلاين'
      : section === 'match'
        ? matchStatus === 'matched'
          ? `🎲 شات خاص (2 بس) مع ${partnerName || 'مستخدم أونلاين'}`
          : '🎲 ماتشميكنج ثنائي (2 بس)'
        : `${GAMING_ROOMS.find((g) => g.id === gamingRoom)?.label || '🎮 غرفة جيمنج'}`;

  return (
    <div className="community-fullscreen-backdrop">
      <div className="community-chat-modal">
        {/* Top Full-Screen App Header */}
        <header className="community-app-header">
          <div className="community-app-brand">
            <button
              type="button"
              className="community-back-btn"
              onClick={onClose}
              aria-label="رجوع لشات إيجي"
            >
              <ArrowRight size={17} />
              <span>رجوع لشات إيجي</span>
            </button>
            <div className="community-app-title-wrap">
              <Users size={20} color="#34d399" />
              <h3>شات المجتمع أونلاين</h3>
              <span className="community-live-pill">● أونلاين</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </header>

        {/* Mobile Compact Tabs (hidden on desktop where sidebar is shown) */}
        <div className="community-mobile-nav">
          <div className="community-rooms-bar">
            <button
              type="button"
              className={`community-room-tab ${section === 'public' ? 'active' : ''}`}
              onClick={() => setSection('public')}
            >
              <Globe size={14} style={{ verticalAlign: 'middle', marginLeft: 5 }} />
              الشات العام
            </button>
            <button
              type="button"
              className={`community-room-tab ${section === 'match' ? 'active' : ''}`}
              onClick={() => setSection('match')}
            >
              <Shuffle size={14} style={{ verticalAlign: 'middle', marginLeft: 5 }} />
              ماتشميكنج (2 بس)
            </button>
            <button
              type="button"
              className={`community-room-tab ${section === 'gaming' ? 'active' : ''}`}
              onClick={() => setSection('gaming')}
            >
              <Gamepad2 size={14} style={{ verticalAlign: 'middle', marginLeft: 5 }} />
              غرف الجيمنج (7)
            </button>
          </div>
          {section === 'gaming' && (
            <div className="community-games-strip">
              {GAMING_ROOMS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`community-game-pill ${gamingRoom === g.id ? 'active' : ''}`}
                  onClick={() => setGamingRoom(g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Full-Screen App Body: Desktop Sidebar + Main Chat Stage */}
        <div className="community-app-body">
          <aside className="community-sidebar">
            <div className="community-sidebar-section">
              <div className="community-sidebar-label">الغرف الرئيسية</div>
              <button
                type="button"
                className={`community-channel-btn ${section === 'public' ? 'active' : ''}`}
                onClick={() => setSection('public')}
              >
                <Globe size={16} />
                <span>الشات العام</span>
              </button>
              <button
                type="button"
                className={`community-channel-btn ${section === 'match' ? 'active' : ''}`}
                onClick={() => setSection('match')}
              >
                <Shuffle size={16} />
                <span>ماتشميكنج (2 بس)</span>
              </button>
            </div>

            <div className="community-sidebar-section">
              <div className="community-sidebar-label">
                <Gamepad2 size={13} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
                غرف الجيمنج (7 ألعاب)
              </div>
              {GAMING_ROOMS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`community-channel-btn ${section === 'gaming' && gamingRoom === g.id ? 'active' : ''}`}
                  onClick={() => {
                    setSection('gaming');
                    setGamingRoom(g.id);
                  }}
                >
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
          </aside>

          <main className="community-main-stage">
            <div className="community-stage-banner">
              <span>{activeRoomTitle}</span>
              <span className="community-stage-hint">تقدر تستدعي شات إيجي 🤖 في أي لحظة</span>
            </div>

            {!user ? (
              <div className="community-guest-gate">
                <Users size={44} color="#34d399" />
                <h4>ادخل اتكلم أونلاين مع الناس والـ AI! 🌍💬</h4>
                <p>
                  سجّل بحساب Google في ثانية واحدة عشان تدخل الشات العام، غرف الجيمنج، أو الماتشميكنج الثنائي وتستدعي شات إيجي معاكم!
                </p>
                <button type="button" className="btn-primary" onClick={() => onSignIn?.()}>
                  <LogIn size={16} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                  سجّل بحساب Google وادخل الشات
                </button>
              </div>
            ) : section === 'match' && matchStatus !== 'matched' ? (
              <div className="community-guest-gate">
                <Shuffle size={48} color="#67e8f9" className={matchStatus === 'searching' ? 'spin-slow' : ''} />
                <h4>
                  {matchStatus === 'searching'
                    ? 'جاري البحث عن شخص أونلاين دلوقتي... 🔍'
                    : 'شات ماتشميكنج ثنائي (2 بس مع بعض!) 🎲'}
                </h4>
                <p>
                  {matchStatus === 'searching'
                    ? 'أول ما شخص تاني يضغط بحث، هتدخلوا سوا في غرفة خاصة بيكم إنتوا الاتنين بس — وتقدروا تستدعوا شات إيجي AI يهزّر معاكم!'
                    : 'اضغط بحث وهندخّلك في شات خاص 1 ضد 1 مع شخص عشوائي أونلاين — وتقدروا تستدعوا شات إيجي مع بعض في أي لحظة!'}
                </p>
                {errorMsg && <div className="community-error">{errorMsg}</div>}
                {matchStatus === 'searching' ? (
                  <button type="button" className="btn-secondary" onClick={() => leaveMatch(false)}>
                    إلغاء البحث
                  </button>
                ) : (
                  <button type="button" className="btn-primary" onClick={startMatchmaking}>
                    <Shuffle size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                    ابحث عن شخص أونلاين الآن 🔍
                  </button>
                )}
              </div>
            ) : (
              <>
                {section === 'match' && matchStatus === 'matched' && (
                  <div className="community-match-bar">
                    <span>
                      💬 شات خاص مع: <strong>{partnerName || 'مستخدم أونلاين'}</strong> (2 فقط)
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="community-match-action"
                        onClick={() => leaveMatch(true)}
                      >
                        <RefreshCw size={12} /> حد تاني
                      </button>
                      <button
                        type="button"
                        className="community-match-action danger"
                        onClick={() => leaveMatch(false)}
                      >
                        إنهاء
                      </button>
                    </div>
                  </div>
                )}
                {renderMessagesArea()}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
