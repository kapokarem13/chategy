import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eraser,
  Image as ImageIcon,
  Pencil,
  Sparkles,
  X,
  XCircle
} from 'lucide-react';

const CHALK_COLORS = ['#f8fafc', '#fde047', '#67e8f9', '#f472b6'];

export default function WhiteboardPanel({ lesson, buildApiHeaders, onClose }) {
  const [activeTab, setActiveTab] = useState('learn'); // learn | exam
  const [partIdx, setPartIdx] = useState(0);
  const [partImages, setPartImages] = useState({});
  const [partImgLoading, setPartImgLoading] = useState({});
  const [partAnswers, setPartAnswers] = useState({});
  const [examAnswers, setExamAnswers] = useState({});
  const [examSubmitted, setExamSubmitted] = useState(false);

  const [drawEnabled, setDrawEnabled] = useState(false);
  const [chalkColor, setChalkColor] = useState(CHALK_COLORS[0]);
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef(null);

  const parts = Array.isArray(lesson?.parts)
    ? lesson.parts
    : Array.isArray(lesson?.steps)
      ? lesson.steps
      : [];
  const exam = Array.isArray(lesson?.exam) ? lesson.exam : [];

  useEffect(() => {
    setActiveTab('learn');
    setPartIdx(0);
    setPartImages({});
    setPartImgLoading({});
    setPartAnswers({});
    setExamAnswers({});
    setExamSubmitted(false);
  }, [lesson?.title, parts.length]);

  const currentPart = parts[partIdx] || null;

  // Auto-fetch AI educational illustration for the active part!
  useEffect(() => {
    if (activeTab !== 'learn' || !currentPart?.imagePrompt) return;
    if (partImages[partIdx] || partImgLoading[partIdx]) return;

    let cancelled = false;
    setPartImgLoading((prev) => ({ ...prev, [partIdx]: true }));

    (async () => {
      try {
        const headers = buildApiHeaders
          ? await buildApiHeaders(true)
          : { 'Content-Type': 'application/json' };
        const r = await fetch('/api/generate-image', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: currentPart.imagePrompt,
            isLessonIllustration: true
          })
        });
        if (!r.ok) return;
        const data = await r.json().catch(() => ({}));
        if (!cancelled && data?.imageUrl) {
          setPartImages((prev) => ({ ...prev, [partIdx]: data.imageUrl }));
        }
      } catch {
        // Silent fail if offline
      } finally {
        if (!cancelled) {
          setPartImgLoading((prev) => ({ ...prev, [partIdx]: false }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTab, partIdx, currentPart?.imagePrompt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      canvas.width = Math.max(300, Math.floor(rect.width));
      canvas.height = Math.max(240, Math.floor(rect.height));
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [activeTab, partIdx]);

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
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  };

  const examScore = exam.reduce((acc, q, i) => {
    return acc + (examAnswers[i] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <section className="whiteboard-panel" aria-label="سبورة الشرح التفاعلية">
      <div className="wb-header">
        <div className="wb-title-row">
          <Sparkles size={16} />
          <strong>{lesson?.title || 'سبورة شات إيجي الذكية'}</strong>
        </div>

        <div className="wb-tools">
          {parts.length > 0 && (
            <>
              <button
                type="button"
                className={`wb-btn ${activeTab === 'learn' ? 'active' : ''}`}
                onClick={() => setActiveTab('learn')}
              >
                الشرح ({parts.length} أجزاء)
              </button>
              {exam.length > 0 && (
                <button
                  type="button"
                  className={`wb-btn ${activeTab === 'exam' ? 'active' : ''}`}
                  onClick={() => setActiveTab('exam')}
                >
                  <ClipboardCheck size={13} />
                  امتحان ({exam.length})
                </button>
              )}
            </>
          )}

          <button
            type="button"
            className={`wb-btn ${drawEnabled ? 'active' : ''}`}
            onClick={() => setDrawEnabled((v) => !v)}
          >
            <Pencil size={13} />
            قلم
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
                    aria-label="لون"
                  />
                ))}
              </div>
              <button type="button" className="wb-btn" onClick={clearBoard}>
                <Eraser size={13} />
              </button>
            </>
          )}

          {onClose && (
            <button type="button" className="wb-btn" onClick={onClose} aria-label="إغلاق">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="wb-surface wb-surface-tall">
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

        {parts.length === 0 ? (
          <div className="wb-empty">
            اكتب اسم أي درس أو موضوع في الشات (فيزياء، رياضة، كيمياء، تاريخ، برمجة...)، و<strong>شات إيجي</strong> هيشرحلك كل جزء على السبورة مع <strong>صور توضيحية + سؤال فهم على كل جزء + امتحان تفاعلي بدرجة فورية!</strong>
          </div>
        ) : activeTab === 'learn' && currentPart ? (
          <div className="wb-steps">
            {lesson?.summary && <div className="wb-summary">{lesson.summary}</div>}

            <div className="wb-part-pills">
              {parts.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`wb-part-pill ${idx === partIdx ? 'active' : ''}`}
                  onClick={() => setPartIdx(idx)}
                >
                  الجزء {idx + 1}
                </button>
              ))}
            </div>

            <div className="wb-step-card">
              <div className="wb-step-head">{currentPart.heading}</div>
              <div className="wb-step-body">{currentPart.body}</div>
              {currentPart.formula && <div className="wb-formula">{currentPart.formula}</div>}

              {partImgLoading[partIdx] && (
                <div className="wb-img-loading">
                  <ImageIcon size={15} />
                  جاري رسم صورة توضيحية للجزء ده...
                </div>
              )}

              {partImages[partIdx] && (
                <img
                  src={partImages[partIdx]}
                  alt={currentPart.heading}
                  className="wb-lesson-img"
                />
              )}

              {currentPart.checkQuestion && (
                <div className="wb-check-box">
                  <div className="wb-check-title">
                    سؤال سريع على الجزء ده: {currentPart.checkQuestion.question}
                  </div>
                  <div className="wb-options">
                    {(currentPart.checkQuestion.options || []).map((opt, oIdx) => {
                      const chosen = partAnswers[partIdx];
                      const isAnswered = chosen !== undefined;
                      const isCorrect = oIdx === currentPart.checkQuestion.correctIndex;
                      let cls = 'wb-opt';
                      if (isAnswered && isCorrect) cls += ' correct';
                      else if (isAnswered && chosen === oIdx && !isCorrect) cls += ' wrong';
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          className={cls}
                          onClick={() => setPartAnswers((prev) => ({ ...prev, [partIdx]: oIdx }))}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {partAnswers[partIdx] !== undefined && (
                    <div className="wb-explain">
                      {partAnswers[partIdx] === currentPart.checkQuestion.correctIndex ? (
                        <CheckCircle2 size={15} color="#34d399" />
                      ) : (
                        <XCircle size={15} color="#fb7185" />
                      )}
                      <span>
                        {partAnswers[partIdx] === currentPart.checkQuestion.correctIndex
                          ? 'برافووو عليك يا بطل! '
                          : 'قربت جداً! '}
                        {currentPart.checkQuestion.explanation}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="wb-step-controls">
              <button
                type="button"
                className="wb-btn"
                disabled={partIdx === 0}
                onClick={() => setPartIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronRight size={15} />
                الجزء السابق
              </button>

              {partIdx < parts.length - 1 ? (
                <button
                  type="button"
                  className="wb-next-btn"
                  onClick={() => setPartIdx((i) => Math.min(parts.length - 1, i + 1))}
                >
                  الجزء التالي ({partIdx + 2}/{parts.length})
                  <ChevronLeft size={15} />
                </button>
              ) : (
                exam.length > 0 && (
                  <button
                    type="button"
                    className="wb-next-btn"
                    onClick={() => setActiveTab('exam')}
                  >
                    <ClipboardCheck size={15} />
                    ابدأ الامتحان التفاعلي!
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="wb-steps">
            <div className="wb-exam-head">
              <Award size={18} />
              <strong>امتحان تفاعلي شامل — اختبر فهمك</strong>
            </div>

            {exam.map((q, qIdx) => (
              <div key={qIdx} className="wb-check-box">
                <div className="wb-check-title">
                  {qIdx + 1}. {q.question}
                </div>
                <div className="wb-options">
                  {(q.options || []).map((opt, oIdx) => {
                    const chosen = examAnswers[qIdx];
                    let cls = 'wb-opt';
                    if (!examSubmitted && chosen === oIdx) cls += ' selected';
                    if (examSubmitted && oIdx === q.correctIndex) cls += ' correct';
                    else if (examSubmitted && chosen === oIdx && oIdx !== q.correctIndex) cls += ' wrong';
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        className={cls}
                        disabled={examSubmitted}
                        onClick={() => setExamAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {examSubmitted && q.explanation && (
                  <div className="wb-explain">
                    <span>{q.explanation}</span>
                  </div>
                )}
              </div>
            ))}

            {!examSubmitted ? (
              <button
                type="button"
                className="wb-next-btn"
                onClick={() => setExamSubmitted(true)}
                disabled={Object.keys(examAnswers).length < exam.length}
              >
                صحّح الامتحان واعرف درجتي ({Object.keys(examAnswers).length}/{exam.length})
              </button>
            ) : (
              <div className="wb-score-card">
                <Award size={22} />
                <div>
                  <strong>
                    درجتك: {examScore} من {exam.length} (
                    {Math.round((examScore / Math.max(1, exam.length)) * 100)}%)
                  </strong>
                  <p>
                    {examScore === exam.length
                      ? 'برافوووو عليك يا أسطورة!! قفّلت الامتحان بالدرجة النهائية، مفيش حد في الدنيا أشطر منك!'
                      : 'عاش يا بطل! راجع الأسئلة اللي غلطت فيها وجرب تاني هتقفلها المرة الجاية!'}
                  </p>
                </div>
                <button
                  type="button"
                  className="wb-btn"
                  onClick={() => {
                    setExamAnswers({});
                    setExamSubmitted(false);
                  }}
                >
                  إعادة الامتحان
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
