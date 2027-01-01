import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc
} from 'firebase/firestore';
import { Brain, Coins, Gamepad2, Grid3X3, Sparkles, Trash2, Trophy, Users, X } from 'lucide-react';
import { db } from './firebase';
import XoArena3D from './XoArena3D.jsx';

// Firestore rules only accept timestamps within a window of SERVER time, so correct for a wrong phone clock.
let serverOffsetMs = 0;
let offsetRequested = false;
function syncServerClock() {
  if (offsetRequested || typeof fetch === 'undefined') return;
  offsetRequested = true;
  const t0 = Date.now();
  fetch('/manifest.json', { method: 'HEAD', cache: 'no-store' })
    .then((r) => {
      const d = r.headers.get('date');
      if (!d) return;
      const serverMs = new Date(d).getTime();
      if (Number.isFinite(serverMs)) serverOffsetMs = serverMs - (t0 + Date.now()) / 2;
    })
    .catch(() => {
      offsetRequested = false;
    });
}
const nowMs = () => Math.round(Date.now() + serverOffsetMs);
const stamp = (game) => Math.max(nowMs(), Number(game?.createdAt) || 0);

const TRIVIA_BANK = [
  { q: 'ما هي أطول سورة في القرآن الكريم؟', options: ['آل عمران', 'البقرة', 'النساء', 'المائدة'], answer: 1 },
  { q: 'في أي مدينة مصرية توجد مكتبة الإسكندرية؟', options: ['القاهرة', 'الأقصر', 'الإسكندرية', 'أسوان'], answer: 2 },
  { q: 'كم عدد لاعبي فريق كرة القدم داخل الملعب؟', options: ['9', '10', '11', '12'], answer: 2 },
  { q: 'ما اسم المدينة الخيالية في لعبة GTA 5؟', options: ['Vice City', 'Liberty City', 'Los Santos', 'San Fierro'], answer: 2 },
  { q: 'أكبر كوكب في المجموعة الشمسية هو؟', options: ['المريخ', 'المشتري', 'زحل', 'الأرض'], answer: 1 },
  { q: 'من هو الهداف التاريخي لمنتخب مصر؟', options: ['محمد صلاح', 'حسام حسن', 'أبو تريكة', 'عماد متعب'], answer: 1 },
  { q: 'كم عدد قارات العالم؟', options: ['5', '6', '7', '8'], answer: 2 },
  { q: 'في ببجي موبايل، إيه أشهر خريطة كلاسيكية؟', options: ['Erangel', 'Miramar', 'Sanhok', 'Livik'], answer: 0 },
  { q: 'ما هو أسرع حيوان بري في العالم؟', options: ['الأسد', 'النمر', 'الفهد', 'الغزال'], answer: 2 },
  { q: 'في لعبة روكيت ليج، إيه اللي بتلعب بيه كورة؟', options: ['دراجات', 'عربيات صاروخية', 'طيارات', 'روبوتات'], answer: 1 },
  { q: 'ما هي عاصمة اليابان؟', options: ['سول', 'بكين', 'طوكيو', 'أوساكا'], answer: 2 },
  { q: 'كم عدد أيام السنة الكبيسة؟', options: ['364', '365', '366', '367'], answer: 2 },
  { q: 'أطول نهر في قارة أفريقيا هو؟', options: ['نهر الكونغو', 'نهر النيل', 'نهر النيجر', 'نهر الزمبيزي'], answer: 1 },
  { q: 'ما هي لغة البرمجة الأساسية لبناء صفحات الويب التفاعلية؟', options: ['JavaScript', 'C', 'Swift', 'Ruby'], answer: 0 },
  { q: 'في لعبة فورتنايت، إيه اسم الباص اللي بتنزل منه؟', options: ['Sky Bus', 'Battle Bus', 'Storm Bus', 'Victory Bus'], answer: 1 },
  { q: 'أي منتخب فاز بكأس العالم 2022؟', options: ['فرنسا', 'البرازيل', 'الأرجنتين', 'المغرب'], answer: 2 },
  { q: 'حاجة كل ما تاخد منها تكبر؟', options: ['النار', 'الحفرة', 'البحر', 'السحابة'], answer: 1 },
  { q: 'شركة إيه اللي طورت لعبة FIFA / EA FC؟', options: ['Konami', 'EA Sports', 'Rockstar', 'Epic Games'], answer: 1 },
  { q: 'كم عدد أضلاع الشكل السداسي؟', options: ['5', '6', '7', '8'], answer: 1 },
  { q: 'ما هو الغاز اللي بنتنفسه عشان نعيش؟', options: ['النيتروجين', 'الهيدروجين', 'الأكسجين', 'الهيليوم'], answer: 2 },
  { q: 'العملة الرسمية في مصر هي؟', options: ['الريال', 'الدينار', 'الجنيه المصري', 'الدرهم'], answer: 2 },
  { q: 'في روبلوكس، العملة الرسمية جوه اللعبة اسمها إيه؟', options: ['V-Bucks', 'Robux', 'UC', 'Coins'], answer: 1 },
  { q: 'أي حيوان يُلقب بسفينة الصحراء؟', options: ['الحصان', 'الجمل', 'الثعلب', 'الذئب'], answer: 1 },
  { q: 'مين النادي الأكثر تتويجاً بدوري أبطال أفريقيا؟', options: ['الزمالك', 'الترجي', 'الأهلي المصري', 'الوداد'], answer: 2 }
];

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

function checkXoWin(board, mark) {
  return WIN_LINES.some(([a, b, c]) => board[a] === mark && board[b] === mark && board[c] === mark);
}

export default function ChatGamesPanel({ user, isOwner, scope, onClose, onPostChatNote }) {
  // scope: { col: 'communityGames' | 'friendChats' | 'privateMatches', parentId?: string, room: string }
  const [games, setGames] = useState([]);
  const [busy, setBusy] = useState(false);
  const [localTriviaPick, setLocalTriviaPick] = useState({});
  const [err, setErr] = useState('');
  const [arenaNotice, setArenaNotice] = useState('');
  const [dismissedArena, setDismissedArena] = useState({});
  const [rematchWaiting, setRematchWaiting] = useState(false);
  const lastOpponentRef = React.useRef(null); // { uid, createdAt } — for rematch auto-join

  useEffect(() => {
    syncServerClock();
  }, []);

  const safeName = useMemo(
    () => String(user?.displayName || 'لاعب ChatEGY').trim().slice(0, 60) || 'لاعب',
    [user]
  );

  const getGamesCollectionRef = () => {
    if (!scope) return null;
    if (scope.col === 'communityGames') {
      return collection(db, 'communityGames');
    }
    if (scope.parentId) {
      return collection(db, scope.col, scope.parentId, 'games');
    }
    return null;
  };

  const getGameDocRef = (gameId) => {
    if (!scope) return null;
    if (scope.col === 'communityGames') {
      return doc(db, 'communityGames', gameId);
    }
    if (scope.parentId) {
      return doc(db, scope.col, scope.parentId, 'games', gameId);
    }
    return null;
  };

  useEffect(() => {
    const colRef = getGamesCollectionRef();
    if (!user || !colRef) {
      setGames([]);
      return undefined;
    }
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(20));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((g) => scope.col !== 'communityGames' || g.room === scope.room)
          .slice(0, 5);
        setGames(list);
        setErr('');
      },
      (e) => {
        console.warn('Chat games listener error:', e);
      }
    );
    return () => unsub();
  }, [user, scope?.col, scope?.parentId, scope?.room]);

  // Private 3D arena: the newest XO game I'm actually playing in (or waiting for after a rematch request)
  const arenaGame = useMemo(() => {
    if (!user) return null;
    const mine = games
      .filter(
        (g) =>
          g.type === 'xo' &&
          !dismissedArena[g.id] &&
          (g.hostUid === user.uid || g.guestUid === user.uid) &&
          ((g.status === 'playing' && nowMs() - (g.updatedAt || 0) < 30 * 60 * 1000) ||
            (g.status === 'finished' && nowMs() - (g.updatedAt || 0) < 10 * 60 * 1000) ||
            (g.status === 'waiting' && g.hostUid === user.uid && rematchWaiting))
      )
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return mine[0] || null;
  }, [games, user, dismissedArena, rematchWaiting]);

  useEffect(() => {
    if (!arenaGame || !user) return;
    lastOpponentRef.current = {
      uid: arenaGame.hostUid === user.uid ? arenaGame.guestUid : arenaGame.hostUid,
      createdAt: arenaGame.createdAt || 0
    };
    if (arenaGame.status !== 'waiting' && rematchWaiting) setRematchWaiting(false);
  }, [arenaGame, user, rematchWaiting]);

  // Opponent pressed "play again" → auto-join their fresh game so both land in the arena together
  useEffect(() => {
    const opp = lastOpponentRef.current;
    if (!opp || !user || !arenaGame) return;
    if (arenaGame.status === 'playing') return;
    // If both pressed "play again" at once, the larger uid joins the smaller uid's game (no deadlock)
    if (rematchWaiting && user.uid < opp.uid) return;
    const offer = games.find(
      (g) =>
        g.type === 'xo' &&
        g.status === 'waiting' &&
        g.hostUid === opp.uid &&
        (g.createdAt || 0) > opp.createdAt
    );
    if (offer) {
      setRematchWaiting(false);
      joinGame(offer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, arenaGame, user, rematchWaiting]);

  const handleRematch = async () => {
    if (!arenaGame || !user || busy) return;
    setArenaNotice('');
    setRematchWaiting(true);
    if (arenaGame.hostUid === user.uid) {
      await deleteGame(arenaGame.id);
    }
    setDismissedArena((d) => ({ ...d, [arenaGame.id]: true }));
    await createGame('xo', { silent: true });
  };

  const handleLeaveArena = () => {
    if (arenaGame) setDismissedArena((d) => ({ ...d, [arenaGame.id]: true }));
    lastOpponentRef.current = null;
    setRematchWaiting(false);
    onClose?.();
  };

  const createGame = async (type, opts = {}) => {
    const colRef = getGamesCollectionRef();
    if (!user || !colRef || busy) return;
    setBusy(true);
    setErr('');
    const now = nowMs();
    const roomVal = scope.col === 'communityGames' ? scope.room : 'private';
    const qIdx = type === 'trivia' ? Math.floor(Math.random() * TRIVIA_BANK.length) : 0;

    const payload = {
      type,
      room: roomVal,
      status: type === 'trivia' ? 'playing' : 'waiting',
      hostUid: user.uid,
      hostName: safeName,
      guestUid: '',
      guestName: '',
      turn: type === 'trivia' ? '' : 'X',
      board: type === 'xo' ? ['', '', '', '', '', '', '', '', ''] : [],
      remaining: type === 'nim21' ? 21 : 0,
      questionIndex: qIdx,
      winnerUid: '',
      winnerName: '',
      resultText: '',
      createdAt: now,
      updatedAt: now
    };

    try {
      await addDoc(colRef, payload);
      if (onPostChatNote && !opts.silent) {
        const label =
          type === 'xo'
            ? '❌⭕ فتح لعبة إكس أو (X/O) أونلاين! اضغط "🎮 ألعاب الشات" وانضم دلوقتي!'
            : type === 'nim21'
              ? '🪙 فتح تحدي الـ 21 أونلاين! اضغط "🎮 ألعاب الشات" واتحداه دلوقتي!'
              : '🧠 نزل فزورة جديدة في "🎮 ألعاب الشات"! مين هيعرف الإجابة الصح؟';
        onPostChatNote(label);
      }
    } catch (e) {
      console.warn('Create chat game error:', e);
      setErr('تعذر بدء اللعبة حالياً، تأكد إنك مسجّل بحساب Google.');
    } finally {
      setBusy(false);
    }
  };

  const joinGame = async (game) => {
    const ref = getGameDocRef(game.id);
    if (!ref || !user || game.hostUid === user.uid) return;
    setErr('');
    try {
      await updateDoc(ref, {
        status: 'playing',
        guestUid: user.uid,
        guestName: safeName,
        updatedAt: stamp(game)
      });
    } catch (e) {
      console.warn('Join game error:', e);
      setErr('تعذر الانضمام — ممكن حد تاني سبقك!');
    }
  };

  const playXoCell = async (game, idx) => {
    const ref = getGameDocRef(game.id);
    if (!ref || !user || game.status !== 'playing') return;
    const isHost = game.hostUid === user.uid;
    const isGuest = game.guestUid === user.uid;
    if (!isHost && !isGuest) return;
    const myMark = isHost ? 'X' : 'O';
    if (game.turn !== myMark || game.board[idx] !== '') return;

    const nextBoard = [...game.board];
    nextBoard[idx] = myMark;
    const myName = isHost ? game.hostName : game.guestName;
    const won = checkXoWin(nextBoard, myMark);
    const full = nextBoard.every((c) => c !== '');

    const patch = {
      board: nextBoard,
      updatedAt: stamp(game)
    };

    if (won) {
      patch.status = 'finished';
      patch.winnerUid = user.uid;
      patch.winnerName = myName;
      patch.resultText = `🏆 ${myName} (${myMark}) كسب الدور!`;
    } else if (full) {
      patch.status = 'finished';
      patch.winnerUid = '';
      patch.winnerName = '';
      patch.resultText = '🤝 تعادل! العبوا دور تاني!';
    } else {
      patch.turn = myMark === 'X' ? 'O' : 'X';
    }

    try {
      setArenaNotice('');
      await updateDoc(ref, patch);
    } catch (e) {
      console.warn('Play XO error:', e);
      setArenaNotice('تعذر تسجيل حركتك — اتأكد من النت وجرب تاني.');
    }
  };

  const playNimTake = async (game, takeCount) => {
    const ref = getGameDocRef(game.id);
    if (!ref || !user || game.status !== 'playing') return;
    const isHost = game.hostUid === user.uid;
    const isGuest = game.guestUid === user.uid;
    if (!isHost && !isGuest) return;
    const myMark = isHost ? 'X' : 'O';
    if (game.turn !== myMark) return;
    const nextRem = game.remaining - takeCount;
    if (nextRem < 0) return;

    const myName = isHost ? game.hostName : game.guestName;
    const patch = {
      remaining: nextRem,
      updatedAt: stamp(game)
    };

    if (nextRem === 0) {
      patch.status = 'finished';
      patch.winnerUid = user.uid;
      patch.winnerName = myName;
      patch.resultText = `🏆 ${myName} خد آخر عملة وكسب تحدي الـ 21!`;
    } else {
      patch.turn = myMark === 'X' ? 'O' : 'X';
    }

    try {
      await updateDoc(ref, patch);
    } catch (e) {
      console.warn('Play Nim21 error:', e);
    }
  };

  const revealTrivia = async (game) => {
    const ref = getGameDocRef(game.id);
    if (!ref || !user || game.hostUid !== user.uid || game.status !== 'playing') return;
    const item = TRIVIA_BANK[game.questionIndex % TRIVIA_BANK.length];
    try {
      await updateDoc(ref, {
        status: 'finished',
        resultText: `✅ الإجابة الصحيحة: ${item.options[item.answer]}`,
        updatedAt: stamp(game)
      });
    } catch (e) {
      console.warn('Reveal trivia error:', e);
    }
  };

  const deleteGame = async (gameId) => {
    const ref = getGameDocRef(gameId);
    if (!ref) return;
    try {
      await deleteDoc(ref);
    } catch {
      // ignore
    }
  };

  return (
    <div className="chat-games-drawer">
      <div className="chat-games-head">
        <div className="chat-games-title">
          <Gamepad2 size={16} color="#facc15" />
          <span>ألعاب أونلاين جوه الشات 🎮</span>
        </div>
        <div className="chat-games-launchers">
          <button type="button" className="chat-game-start-btn" disabled={busy} onClick={() => createGame('xo')}>
            <Grid3X3 size={13} /> إكس أو (X/O)
          </button>
          <button type="button" className="chat-game-start-btn" disabled={busy} onClick={() => createGame('nim21')}>
            <Coins size={13} /> تحدي الـ 21
          </button>
          <button type="button" className="chat-game-start-btn" disabled={busy} onClick={() => createGame('trivia')}>
            <Brain size={13} /> فزورة للغرفة
          </button>
          <button type="button" className="icon-btn" onClick={onClose} title="إخفاء الألعاب">
            <X size={15} />
          </button>
        </div>
      </div>

      {err && <div className="community-error">{err}</div>}

      {games.length === 0 ? (
        <div className="chat-games-empty">
          اختار أي لعبة من فوق (إكس أو، تحدي الـ 21، أو فزورة) والعبوها لايف مع بعض جوه الشات! 🔥
        </div>
      ) : (
        <div className="chat-games-list">
          {games.map((g) => {
            const isHost = g.hostUid === user?.uid;
            const isGuest = g.guestUid === user?.uid;
            const canDelete = isOwner || isHost;
            const myMark = isHost ? 'X' : isGuest ? 'O' : '';
            const isMyTurn = g.status === 'playing' && myMark && g.turn === myMark;

            if (g.type === 'xo') {
              return (
                <div key={g.id} className="chat-game-card">
                  <div className="chat-game-card-top">
                    <span>
                      ❌⭕ <strong>{g.hostName}</strong> {g.guestName ? `ضد ${g.guestName}` : '(مستني خصم...)'}
                    </span>
                    {canDelete && (
                      <button type="button" className="community-del-btn" onClick={() => deleteGame(g.id)} title="حذف اللعبة">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  {g.status === 'waiting' && (
                    <div className="chat-game-status">
                      {isHost ? (
                        <span>⏳ مستني حد يدوس "انضم والعب ⭕"...</span>
                      ) : (
                        <button type="button" className="chat-game-join-btn" onClick={() => joinGame(g)}>
                          <Users size={13} /> انضم والعب ⭕
                        </button>
                      )}
                    </div>
                  )}

                  {g.status === 'playing' && (
                    <div className="chat-game-status">
                      {isMyTurn
                        ? `🎯 دورك أنت دلوقتي (${myMark})!`
                        : `⏳ دور ${g.turn === 'X' ? g.hostName : g.guestName} (${g.turn})...`}
                    </div>
                  )}

                  {g.status === 'finished' && (
                    <div className="chat-game-win">
                      <Trophy size={14} /> {g.resultText || 'انتهت اللعبة!'}
                    </div>
                  )}

                  {(isHost || isGuest) && g.status !== 'waiting' ? (
                    <button
                      type="button"
                      className="chat-game-join-btn"
                      onClick={() => setDismissedArena((d) => ({ ...d, [g.id]: false }))}
                    >
                      🎮 ادخل الحلبة الخاصة (3D)
                    </button>
                  ) : g.status !== 'waiting' ? (
                    <div className="chat-game-status">🔒 بيلعبوا في حلبة خاصة — لاعبين اتنين بس</div>
                  ) : null}
                  <div className="xo-grid" style={{ display: 'none' }}>
                    {(g.board || []).map((cell, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`xo-cell ${cell === 'X' ? 'cell-x' : cell === 'O' ? 'cell-o' : ''}`}
                        disabled={!isMyTurn || cell !== ''}
                        onClick={() => playXoCell(g, i)}
                      >
                        {cell}
                      </button>
                    ))}
                  </div>
                </div>
              );
            }

            if (g.type === 'nim21') {
              return (
                <div key={g.id} className="chat-game-card">
                  <div className="chat-game-card-top">
                    <span>
                      🪙 تحدي الـ 21: <strong>{g.hostName}</strong> {g.guestName ? `ضد ${g.guestName}` : '(مستني خصم...)'}
                    </span>
                    {canDelete && (
                      <button type="button" className="community-del-btn" onClick={() => deleteGame(g.id)} title="حذف اللعبة">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  <div className="nim-counter">
                    المتبقي: <strong>{g.remaining}</strong> عملة 🪙
                    <span className="nim-rule">(اللي ياخد آخر عملة يكسب!)</span>
                  </div>

                  {g.status === 'waiting' && (
                    <div className="chat-game-status">
                      {isHost ? (
                        <span>⏳ مستني خصم ينضم...</span>
                      ) : (
                        <button type="button" className="chat-game-join-btn" onClick={() => joinGame(g)}>
                          <Users size={13} /> انضم للتحدي!
                        </button>
                      )}
                    </div>
                  )}

                  {g.status === 'playing' && (
                    <div className="nim-actions">
                      {isMyTurn ? (
                        <>
                          <span>دورك! خد:</span>
                          {[1, 2, 3]
                            .filter((n) => n <= g.remaining)
                            .map((n) => (
                              <button
                                key={n}
                                type="button"
                                className="chat-game-join-btn"
                                onClick={() => playNimTake(g, n)}
                              >
                                -{n} 🪙
                              </button>
                            ))}
                        </>
                      ) : (
                        <span className="chat-game-status">
                          ⏳ دور {g.turn === 'X' ? g.hostName : g.guestName}...
                        </span>
                      )}
                    </div>
                  )}

                  {g.status === 'finished' && (
                    <div className="chat-game-win">
                      <Trophy size={14} /> {g.resultText || 'انتهى التحدي!'}
                    </div>
                  )}
                </div>
              );
            }

            // Live Trivia Card
            const item = TRIVIA_BANK[(g.questionIndex || 0) % TRIVIA_BANK.length];
            const myPick = localTriviaPick[g.id];
            return (
              <div key={g.id} className="chat-game-card trivia-card">
                <div className="chat-game-card-top">
                  <span>
                    🧠 فزورة من <strong>{g.hostName}</strong>
                  </span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {isHost && g.status === 'playing' && (
                      <button type="button" className="chat-game-join-btn" onClick={() => revealTrivia(g)}>
                        <Sparkles size={12} /> اكشف الإجابة
                      </button>
                    )}
                    {canDelete && (
                      <button type="button" className="community-del-btn" onClick={() => deleteGame(g.id)} title="حذف">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="trivia-q">{item.q}</div>
                <div className="trivia-opts">
                  {item.options.map((opt, idx) => {
                    const isPicked = myPick === idx;
                    const showResult = g.status === 'finished' || myPick !== undefined;
                    const isCorrect = idx === item.answer;
                    let cls = 'trivia-opt-btn';
                    if (showResult && isCorrect) cls += ' correct';
                    else if (isPicked && !isCorrect) cls += ' wrong';
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={cls}
                        disabled={myPick !== undefined || g.status === 'finished'}
                        onClick={() => {
                          setLocalTriviaPick((prev) => ({ ...prev, [g.id]: idx }));
                          if (onPostChatNote && isCorrect) {
                            onPostChatNote(`🏆 جاوبت الفزورة صح: "${opt}"! 🔥`);
                          }
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {g.status === 'finished' && (
                  <div className="chat-game-win">
                    <Trophy size={14} /> {g.resultText}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <XoArena3D
        game={arenaGame}
        user={user}
        notice={arenaNotice}
        rematchWaiting={rematchWaiting}
        onCell={(i) => arenaGame && playXoCell(arenaGame, i)}
        onRematch={handleRematch}
        onLeave={handleLeaveArena}
      />
    </div>
  );
}
