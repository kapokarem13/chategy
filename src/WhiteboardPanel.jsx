import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Eraser, Eye, Pencil, Sparkles, X } from 'lucide-react';

const CHALK_COLORS = ['#f8fafc', '#fde047', '#67e8f9', '#f472b6'];

export default function WhiteboardPanel({ lesson, onClose }) {
  const [visibleSteps, setVisibleSteps] = useState(1);
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [chalkColor, setChalkColor] = useState(CHALK_COLORS[0]);

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef(null);

  const steps = Array.isArray(lesson?.steps) ? lesson.steps : [];

  useEffect(() => {
    setVisibleSteps(steps.length > 0 ? 1 : 0);
  }, [lesson?.title, steps.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      canvas.width = Math.max(300, Math.floor(rect.width));
      canvas.height = Math.max(200, Math.floor(rect.height));
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const startDraw = (e) => {
    if (!drawEnabled) return;
    drawingRef.current = true;
    lastPtRef.current = getPoint(e);
  };

  const moveDraw = (e) => {
    if (!drawEnabled || !drawingRef.current || !lastPtRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pt = getPoint(e);
    ctx.strokeStyle = chalkColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const endDraw = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  return (
    <section className="whiteboard-panel" aria-label="سبورة الشرح التفاعلية">
      <div className="wb-header">
        <div className="wb-title-row">
          <Sparkles size={16} />
          <strong>{lesson?.title || 'سبورة ChatEGY التفاعلية'}</strong>
        </div>

        <div className="wb-tools">
          <button
            type="button"
            className={`wb-btn ${drawEnabled ? 'active' : ''}`}
            onClick={() => setDrawEnabled((v) => !v)}
            title="ارسم أو اكتب على السبورة"
          >
            <Pencil size={13} />
            {drawEnabled ? 'إيقاف القلم' : 'قلم السبورة'}
          </button>

          {drawEnabled && (
            <>
              <div className="wb-colors">
                {CHALK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`wb-dot ${chalkColor === c ? 'active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setChalkColor(c)}
                    aria-label="لون الطباشير"
                  />
                ))}
              </div>
              <button type="button" className="wb-btn" onClick={clearBoard} title="مسح الرسم">
                <Eraser size={13} />
              </button>
            </>
          )}

          {onClose && (
            <button type="button" className="wb-btn" onClick={onClose} aria-label="إخفاء السبورة">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="wb-surface">
        <canvas
          ref={canvasRef}
          className={`wb-canvas ${drawEnabled ? 'interactive' : ''}`}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
        />

        {steps.length === 0 ? (
          <div className="wb-empty">
            اسألني عن أي درس (فيزياء، رياضة، كيمياء، إنجليزي، برمجة...) وهكتبلك الشرح والقوانين هنا على السبورة خطوة بخطوة!
          </div>
        ) : (
          <div className="wb-steps">
            {steps.slice(0, visibleSteps).map((step, idx) => (
              <div key={idx} className="wb-step-card">
                <div className="wb-step-head">{step.heading}</div>
                <div className="wb-step-body">{step.body}</div>
                {step.formula && <div className="wb-formula">{step.formula}</div>}
              </div>
            ))}

            {visibleSteps < steps.length && (
              <div className="wb-step-controls">
                <button
                  type="button"
                  className="wb-next-btn"
                  onClick={() => setVisibleSteps((n) => Math.min(steps.length, n + 1))}
                >
                  الخطوة التالية ({visibleSteps}/{steps.length})
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="wb-btn"
                  onClick={() => setVisibleSteps(steps.length)}
                >
                  <Eye size={13} />
                  اعرض الكل
                </button>
              </div>
            )}

            {visibleSteps >= steps.length && lesson?.quiz && (
              <div className="wb-quiz">
                <strong>سؤال سريع ليك:</strong> {lesson.quiz}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
