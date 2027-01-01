import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';

// Private full-screen 3D arena for exactly two players (host = X, guest = O).
export default function XoArena3D({ game, user, onCell, onRematch, onLeave, notice, rematchWaiting }) {
  if (!game || typeof document === 'undefined') return null;
  const isHost = game.hostUid === user?.uid;
  const myMark = isHost ? 'X' : 'O';
  const opponentName = isHost ? game.guestName : game.hostName;
  const isMyTurn = game.status === 'playing' && game.turn === myMark;
  const finished = game.status === 'finished';
  const waiting = game.status === 'waiting';

  let statusText = '';
  if (waiting) statusText = '⏳ مستني خصمك يدخل اللعبة من جديد...';
  else if (finished) statusText = game.resultText || 'انتهت اللعبة!';
  else if (isMyTurn) statusText = `🎯 دورك أنت (${myMark})`;
  else statusText = `⏳ دور ${opponentName || 'الخصم'}...`;

  return createPortal(
    <div className="xo-arena-backdrop" dir="rtl">
      <div className="xo-arena-glow" />
      <div className="xo-arena-card">
        <div className="xo-arena-head">
          <div className="xo-arena-players">
            <span className={`xo-arena-chip ${game.turn === 'X' && game.status === 'playing' ? 'active' : ''}`}>
              ❌ {game.hostName}
            </span>
            <span className="xo-arena-vs">VS</span>
            <span className={`xo-arena-chip ${game.turn === 'O' && game.status === 'playing' ? 'active' : ''}`}>
              ⭕ {game.guestName || '...'}
            </span>
          </div>
          <div className={`xo-arena-status ${finished ? 'done' : isMyTurn ? 'mine' : ''}`}>
            {finished && <Trophy size={16} />} {statusText}
          </div>
          {notice && <div className="xo-arena-notice">{notice}</div>}
        </div>

        <div className="xo-3d-scene">
          <div className="xo-3d-board">
            {(game.board || []).map((cell, i) => (
              <button
                key={i}
                type="button"
                className={`xo-3d-cell ${cell ? `filled ${cell === 'X' ? 'x' : 'o'}` : ''} ${
                  isMyTurn && !cell ? 'playable' : ''
                }`}
                disabled={!isMyTurn || Boolean(cell)}
                onClick={() => onCell(i)}
              >
                <span className="xo-3d-mark">{cell}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="xo-arena-actions">
          <button
            type="button"
            className="xo-arena-btn primary"
            onClick={onRematch}
            disabled={rematchWaiting || waiting}
          >
            <RotateCcw size={16} /> {rematchWaiting ? 'مستني خصمك...' : 'العب مرة أخرى'}
          </button>
          <button type="button" className="xo-arena-btn" onClick={onLeave}>
            <ArrowRight size={16} /> العودة للشات العام
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
