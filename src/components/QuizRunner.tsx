import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  Clock,
  Award,
  ChevronRight,
  ChevronLeft,
  Download,
} from 'lucide-react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation?: string;
}

export interface QuizData {
  title: string;
  description?: string;
  timeLimitSeconds?: number;
  questions: QuizQuestion[];
}

interface QuizRunnerProps {
  quiz: QuizData;
  onFinish?: (score: number, total: number) => void;
  onClose?: () => void;
}

export const QuizRunner: React.FC<QuizRunnerProps> = ({
  quiz,
  onFinish,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    quiz.timeLimitSeconds || 0
  );

  // Timer countdown
  useEffect(() => {
    if (!quiz.timeLimitSeconds || isSubmitted) return;

    setRemainingSeconds(quiz.timeLimitSeconds);
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [quiz, isSubmitted]);

  // Helper to render KaTeX math expressions in text
  const renderMathText = (text: string) => {
    if (!text) return null;
    // Replace $math$ with rendered KaTeX HTML
    const parts = text.split(/(\$[^$]+\$)/g);

    return (
      <span>
        {parts.map((part, i) => {
          if (part.startsWith('$') && part.endsWith('$')) {
            const math = part.slice(1, -1);
            try {
              const html = katex.renderToString(math, {
                throwOnError: false,
                displayMode: false,
              });
              return (
                <span
                  key={i}
                  dangerouslySetInnerHTML={{ __html: html }}
                  className="inline-block mx-1"
                />
              );
            } catch {
              return <span key={i}>{part}</span>;
            }
          }
          return <span key={i}>{part}</span>;
        })}
      </span>
    );
  };

  const handleSelectOption = (optIndex: number) => {
    if (isSubmitted) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentIndex]: optIndex,
    }));
  };

  const handleSubmit = () => {
    setIsSubmitted(true);
    let correctCount = 0;
    quiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctAnswerIndex) {
        correctCount++;
      }
    });
    onFinish?.(correctCount, quiz.questions.length);
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setIsSubmitted(false);
    setCurrentIndex(0);
    if (quiz.timeLimitSeconds) {
      setRemainingSeconds(quiz.timeLimitSeconds);
    }
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(quiz, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_quiz.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const currentQ = quiz.questions[currentIndex] || quiz.questions[0];
  const totalQuestions = quiz.questions.length;
  const answeredCount = Object.keys(selectedAnswers).length;

  let score = 0;
  if (isSubmitted) {
    quiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctAnswerIndex) score++;
    });
  }
  const scorePercent = Math.round((score / (totalQuestions || 1)) * 100);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="h-full flex flex-col bg-slate-50 text-slate-800 overflow-hidden font-sans">
      {/* Quiz Top Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-[#185ba8]/10 text-[#185ba8] rounded-md">
              Gemini Canvas Quiz
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {answeredCount}/{totalQuestions} Terjawab
            </span>
          </div>
          <h2 className="text-base font-bold text-slate-900 mt-1 line-clamp-1">
            {quiz.title}
          </h2>
          {quiz.description && (
            <p className="text-xs text-slate-500 line-clamp-1">{quiz.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {quiz.timeLimitSeconds && !isSubmitted && (
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                remainingSeconds < 60
                  ? 'bg-red-50 text-red-600 border border-red-200 animate-pulse'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>
          )}

          <button
            onClick={handleExportJSON}
            title="Ekspor Soal JSON"
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Question Progress Dots */}
      <div className="px-6 py-2.5 bg-slate-100/70 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
        {quiz.questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = selectedAnswers[idx] !== undefined;
          let dotColor = 'bg-white border-slate-300 text-slate-600';

          if (isSubmitted) {
            const isCorrect = selectedAnswers[idx] === q.correctAnswerIndex;
            dotColor = isCorrect
              ? 'bg-emerald-500 border-emerald-600 text-white'
              : 'bg-red-500 border-red-600 text-white';
          } else if (isCurrent) {
            dotColor = 'bg-[#185ba8] border-[#185ba8] text-white shadow-xs';
          } else if (isAnswered) {
            dotColor = 'bg-blue-100 border-blue-300 text-blue-800';
          }

          return (
            <button
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              className={`w-7 h-7 rounded-lg text-xs font-bold border transition-all flex items-center justify-center shrink-0 cursor-pointer ${dotColor}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {isSubmitted && (
          <div className="bg-gradient-to-r from-[#185ba8] to-blue-600 text-white rounded-2xl p-6 shadow-md flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="w-6 h-6 text-amber-300" />
                <h3 className="text-lg font-bold">Hasil Evaluasi Kuis</h3>
              </div>
              <p className="text-xs text-blue-100">
                Skor Anda: <strong className="text-white text-sm">{score}</strong> dari{' '}
                {totalQuestions} soal ({scorePercent}%)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleRetake}
                className="flex items-center gap-1.5 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Ulangi Kuis
              </button>
            </div>
          </div>
        )}

        {/* Question Card */}
        {currentQ && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Pertanyaan {currentIndex + 1} dari {totalQuestions}
                </span>
                <h3 className="text-base font-semibold text-slate-900 leading-relaxed">
                  {renderMathText(currentQ.question)}
                </h3>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 text-slate-400">
                <HelpCircle className="w-5 h-5" />
              </div>
            </div>

            {/* Options List */}
            <div className="space-y-3 pt-2">
              {currentQ.options.map((opt, optIdx) => {
                const isSelected = selectedAnswers[currentIndex] === optIdx;
                let optionStyle =
                  'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30 text-slate-700';

                if (isSubmitted) {
                  const isCorrect = optIdx === currentQ.correctAnswerIndex;
                  if (isCorrect) {
                    optionStyle = 'border-emerald-500 bg-emerald-50/80 text-emerald-900 font-medium';
                  } else if (isSelected && !isCorrect) {
                    optionStyle = 'border-red-400 bg-red-50/80 text-red-900 font-medium';
                  } else {
                    optionStyle = 'border-slate-200 bg-slate-50/50 text-slate-400';
                  }
                } else if (isSelected) {
                  optionStyle =
                    'border-[#185ba8] bg-blue-50/80 text-[#185ba8] font-medium shadow-xs';
                }

                return (
                  <button
                    key={optIdx}
                    disabled={isSubmitted}
                    onClick={() => handleSelectOption(optIdx)}
                    className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${optionStyle}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center bg-slate-100 text-slate-600 shrink-0">
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="text-xs sm:text-sm">{renderMathText(opt)}</span>
                    </div>

                    {isSubmitted && optIdx === currentQ.correctAnswerIndex && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    {isSubmitted && isSelected && optIdx !== currentQ.correctAnswerIndex && (
                      <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Explanation Section */}
            {isSubmitted && currentQ.explanation && (
              <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1.5 animate-in fade-in">
                <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">
                  Penjelasan & Konsep:
                </span>
                <p className="text-xs text-amber-900/90 leading-relaxed">
                  {renderMathText(currentQ.explanation)}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Action Footer */}
      <div className="bg-white border-t border-slate-200 px-6 py-3.5 flex items-center justify-between shadow-xs">
        <button
          onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
          disabled={currentIndex === 0}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Sebelumnya
        </button>

        <div className="flex items-center gap-2">
          {!isSubmitted ? (
            currentIndex === totalQuestions - 1 ? (
              <button
                onClick={handleSubmit}
                className="px-5 py-2 bg-[#185ba8] hover:bg-[#134885] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Kirim Jawaban
              </button>
            ) : (
              <button
                onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            )
          ) : (
            <button
              onClick={handleRetake}
              className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Kerjakan Ulang
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuizRunner;
