import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Sparkles, XCircle } from 'lucide-react';

/**
 * Extracts ```mcq ... ``` JSON blocks from an AI message and returns ordered segments:
 *   { type: 'text', content: string }
 *   { type: 'mcq', data: { title, questions: [{ q, options, answer, explanation }] } }
 *   { type: 'mcq-loading' } (while streaming an incomplete ```mcq block)
 */
export function parseMessageSegments(rawText) {
  const text = String(rawText || '');
  const segments = [];
  const regex = /```(?:mcq|quiz)\s*\n?([\s\S]*?)```/gi;
  let lastIdx = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const before = text.slice(lastIdx, match.index).trim();
    if (before) segments.push({ type: 'text', content: before });

    const jsonRaw = String(match[1] || '').trim();
    let parsed = null;
    try {
      const obj = JSON.parse(jsonRaw);
      const rawQuestions = Array.isArray(obj) ? obj : Array.isArray(obj?.questions) ? obj.questions : [];
      const cleanQuestions = rawQuestions
        .map((item) => {
          const q = String(item?.q || item?.question || '').trim();
          const options = Array.isArray(item?.options || item?.choices)
            ? (item.options || item.choices).map((o) => String(o || '').trim()).filter(Boolean)
            : [];
          let answer = typeof item?.answer === 'number' ? item.answer : Number(item?.correctIndex);
          if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
            if (typeof item?.answer === 'string') {
              const letterIdx = ['a', 'b', 'c', 'd', 'أ', 'ب', 'ج', 'د'].indexOf(
                item.answer.trim().toLowerCase().slice(0, 1)
              );
              if (letterIdx >= 0) answer = letterIdx % 4;
              else {
                const exactIdx = options.findIndex((o) => o === item.answer.trim());
                answer = exactIdx >= 0 ? exactIdx : 0;
              }
            } else {
              answer = 0;
            }
          }
          const explanation = String(item?.explanation || item?.reason || '').trim();
          if (!q || options.length < 2) return null;
          return { q, options, answer, explanation };
        })
        .filter(Boolean);

      if (cleanQuestions.length > 0) {
        parsed = {
          title: String(obj?.title || 'اختبار MCQ تفاعلي 🎓').trim(),
          questions: cleanQuestions
        };
      }
    } catch {
      parsed = null;
    }

    if (parsed) {
      segments.push({ type: 'mcq', data: parsed });
    } else if (jsonRaw) {
      segments.push({ type: 'text', content: match[0] });
    }
    lastIdx = regex.lastIndex;
  }

  const tail = text.slice(lastIdx);
  // Handle an in-progress streamed ```mcq block gracefully without flashing raw JSON!
  const openIdx = tail.search(/```(?:mcq|quiz)\b/i);
  if (openIdx >= 0) {
    const beforeOpen = tail.slice(0, openIdx).trim();
    if (beforeOpen) segments.push({ type: 'text', content: beforeOpen });
    segments.push({ type: 'mcq-loading' });
  } else if (tail.trim()) {
    segments.push({ type: 'text', content: tail.trim() });
  }

  return segments;
}

const OPTION_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

export function InteractiveMcqCard({ quiz }) {
  const [answers, setAnswers] = useState({});
  const questions = Array.isArray(quiz?.questions) ? quiz.questions : [];

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    questions.forEach((q, idx) => {
      if (answers[idx] !== undefined) {
        answered += 1;
        if (answers[idx] === q.answer) correct += 1;
      }
    });
    return { answered, correct, total: questions.length };
  }, [answers, questions]);

  if (questions.length === 0) return null;

  const handleSelect = (qIdx, optIdx) => {
    if (answers[qIdx] !== undefined) return; // Lock choice once answered for instant feedback
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const allDone = stats.answered === stats.total && stats.total > 0;

  return (
    <div className="mcq-quiz-box" onClick={(e) => e.stopPropagation()}>
      <div className="mcq-quiz-header">
        <div className="mcq-quiz-title">
          <Sparkles size={16} />
          <span>{quiz.title || 'اختبار MCQ تفاعلي'}</span>
        </div>
        <div className="mcq-quiz-score">
          <span>
            الدرجة: <strong>{stats.correct}</strong> / {stats.total}
          </span>
          {stats.answered > 0 && (
            <button
              type="button"
              className="mcq-reset-btn"
              onClick={() => setAnswers({})}
              title="إعادة الحل"
            >
              <RotateCcw size={13} />
              إعادة
            </button>
          )}
        </div>
      </div>

      <div className="mcq-questions-list">
        {questions.map((item, qIdx) => {
          const picked = answers[qIdx];
          const isAnswered = picked !== undefined;
          const isCorrect = isAnswered && picked === item.answer;

          return (
            <div key={qIdx} className="mcq-question-card">
              <div className="mcq-question-text">
                <span className="mcq-q-num">{qIdx + 1}</span>
                <span>{item.q}</span>
              </div>

              <div className="mcq-options-grid">
                {item.options.map((opt, optIdx) => {
                  let stateCls = '';
                  if (isAnswered) {
                    if (optIdx === item.answer) stateCls = 'correct';
                    else if (optIdx === picked) stateCls = 'wrong';
                    else stateCls = 'dimmed';
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      className={`mcq-option-btn ${stateCls}`}
                      disabled={isAnswered}
                      onClick={() => handleSelect(qIdx, optIdx)}
                    >
                      <span className="mcq-opt-letter">{OPTION_LETTERS[optIdx] || optIdx + 1}</span>
                      <span className="mcq-opt-label">{opt}</span>
                      {isAnswered && optIdx === item.answer && (
                        <CheckCircle2 size={16} className="mcq-opt-icon ok" />
                      )}
                      {isAnswered && optIdx === picked && optIdx !== item.answer && (
                        <XCircle size={16} className="mcq-opt-icon bad" />
                      )}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className={`mcq-feedback ${isCorrect ? 'ok' : 'bad'}`}>
                  <strong>
                    {isCorrect ? '✅ إجابة صحيحة يا بطل!' : '❌ إجابة خاطئة — الصح متعلّم بالأخضر'}
                  </strong>
                  {item.explanation && <p>{item.explanation}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {allDone && (
        <div className="mcq-final-banner">
          {stats.correct === stats.total
            ? `🏆 أسطورة!! قفّلت الاختبار ${stats.correct}/${stats.total} بالدرجة النهائية!`
            : stats.correct >= Math.ceil(stats.total * 0.7)
              ? `🔥 ممتاز جداً! جبت ${stats.correct} من ${stats.total} — عاش يا بطل!`
              : `💪 جبت ${stats.correct} من ${stats.total} — راجع الشرح وجرب تعيده تاني!`}
        </div>
      )}
    </div>
  );
}
