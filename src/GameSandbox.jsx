import React, { useState } from 'react';
import { Code2, Gamepad2, Maximize2, Minimize2, RotateCcw } from 'lucide-react';

export default function GameSandbox({ htmlCode }) {
  const [runKey, setRunKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [showCode, setShowCode] = useState(false);

  return (
    <div className={`game-sandbox ${expanded ? 'expanded' : ''}`}>
      <div className="game-bar">
        <div className="game-bar-title">
          <Gamepad2 size={16} />
          <span>لعبة ChatEGY التفاعلية — العب دلوقتي!</span>
        </div>
        <div className="game-bar-actions">
          <button
            type="button"
            className="game-btn"
            onClick={() => setRunKey((k) => k + 1)}
            title="إعادة تشغيل اللعبة"
          >
            <RotateCcw size={14} />
            إعادة
          </button>
          <button
            type="button"
            className="game-btn"
            onClick={() => setShowCode((v) => !v)}
            title="عرض أو إخفاء الكود"
          >
            <Code2 size={14} />
            {showCode ? 'إخفاء الكود' : 'الكود'}
          </button>
          <button
            type="button"
            className="game-btn"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'تصغير' : 'ملء الشاشة'}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {expanded ? 'تصغير' : 'تكبير'}
          </button>
        </div>
      </div>

      <iframe
        key={runKey}
        title="ChatEGY Interactive Game"
        srcDoc={htmlCode}
        sandbox="allow-scripts"
        className="game-frame"
      />

      {showCode && (
        <pre className="game-code-view">
          <code>{htmlCode}</code>
        </pre>
      )}
    </div>
  );
}
