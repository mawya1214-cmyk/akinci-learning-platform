import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
} from 'lucide-react';
import { ALL_LESSONS } from '../data/lessons';
import { AircraftPartId, ChapterProgress, LabMode, Lesson, StudentProgressState } from '../types/curriculum';
import { AkinciLabCanvas } from './AkinciLabCanvas';
import { LessonDiagram } from './LessonDiagram';

interface LessonsViewProps {
  selectedLessonId: number;
  onSelectLesson: (lessonId: number) => void;
  progress: StudentProgressState;
  onToggleStep: (lessonId: number, stepId: string) => void;
  onMarkStepCompleted: (lessonId: number, stepId: string) => void;
  onSelectQuizAnswer: (lessonId: number, questionId: string, optionIndex: number) => void;
  onSubmitQuiz: (lessonId: number, scorePercent: number) => void;
  onGoToSimulator: () => void;
  onGoToCertificate: () => void;
}

function getComprehensionStatus(lesson: Lesson, cp?: ChapterProgress): {
  label: string;
  percent: number;
  toneClass: string;
} {
  if (!cp) {
    return { label: 'لم يبدأ بعد', percent: 0, toneClass: 'text-slate-400' };
  }
  const stepsRatio = lesson.steps.length > 0 ? cp.completedStepIds.length / lesson.steps.length : 0;
  const quizRatio = cp.quizScore !== null ? cp.quizScore / 100 : 0;
  const combined = Math.round((stepsRatio * 0.4 + quizRatio * 0.6) * 100);

  if (combined >= 85) {
    return { label: 'استيعاب متقن', percent: combined, toneClass: 'text-emerald-400' };
  }
  if (combined >= 60) {
    return { label: 'استيعاب جيد جداً', percent: combined, toneClass: 'text-sky-400' };
  }
  if (combined > 0) {
    return { label: 'قيد التقدم', percent: combined, toneClass: 'text-amber-400' };
  }
  return { label: 'لم يبدأ بعد', percent: 0, toneClass: 'text-slate-400' };
}

export const LessonsView: React.FC<LessonsViewProps> = ({
  selectedLessonId,
  onSelectLesson,
  progress,
  onToggleStep,
  onMarkStepCompleted,
  onSelectQuizAnswer,
  onSubmitQuiz,
  onGoToSimulator,
  onGoToCertificate,
}) => {
  const lesson = useMemo(
    () => ALL_LESSONS.find((l) => l.id === selectedLessonId) ?? ALL_LESSONS[0],
    [selectedLessonId]
  );

  const chapterProgress = progress.chapters[lesson.id];
  const comprehension = getComprehensionStatus(lesson, chapterProgress);

  const [activePart, setActivePart] = useState<AircraftPartId | null>(lesson.focusPart ?? null);
  const [activeLabMode, setActiveLabMode] = useState<LabMode>(lesson.labMode);
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  // Sync 3D model state when switching lessons
  React.useEffect(() => {
    setActivePart(lesson.focusPart ?? null);
    setActiveLabMode(lesson.labMode);
    setActiveStepIdx(0);
  }, [lesson.id, lesson.focusPart, lesson.labMode]);

  const handleActivateStep = (idx: number) => {
    setActiveStepIdx(idx);
    const step = lesson.steps[idx];
    if (step) {
      if (step.highlightPart) setActivePart(step.highlightPart);
      if (step.labMode) setActiveLabMode(step.labMode);
      onMarkStepCompleted(lesson.id, step.id);
    }
  };

  const handleGradeQuiz = () => {
    const answers = chapterProgress?.quizAnswers ?? {};
    let correct = 0;
    lesson.quiz.forEach((q) => {
      if (answers[q.id] === q.correctIndex) correct += 1;
    });
    const score = Math.round((correct / lesson.quiz.length) * 100);
    onSubmitQuiz(lesson.id, score);
  };

  const nextLesson = ALL_LESSONS.find((l) => l.id === lesson.id + 1);
  const prevLesson = ALL_LESSONS.find((l) => l.id === lesson.id - 1);

  return (
    <section className="mx-auto w-full max-w-[1400px] overflow-x-hidden px-4 py-6 sm:px-6">
      {/* Curriculum Top Strip: All 10 Free Unlocked Chapters */}
      <div className="mb-6 rounded-xl border border-slate-800 bg-[#131C29] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-display text-xl font-extrabold text-white sm:text-2xl">
              المنهج التفاعلي الشامل (10 فصول مجانية ومفتوحة بالكامل)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              لا توجد اشتراكات ولا دروس مقفلة — اختر أي فصل للبدء أو المتابعة، ويُحفظ تقدمك تلقائياً على جهازك.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
          {ALL_LESSONS.map((item) => {
            const cp = progress.chapters[item.id];
            const isActive = item.id === lesson.id;
            const isCompleted = cp?.quizSubmitted && (cp.quizScore ?? 0) >= 60;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectLesson(item.id)}
                className={`flex flex-col items-start justify-between rounded-lg border p-2.5 text-right transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#008B3D] bg-[#007229]/20 text-white'
                    : isCompleted
                    ? 'border-emerald-700/50 bg-emerald-950/20 text-slate-200 hover:border-emerald-500/70'
                    : 'border-slate-800 bg-[#0B111A]/80 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <div className="flex w-full items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono-tech">{item.id < 10 ? `0${item.id}` : item.id}</span>
                  {isCompleted && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                </div>
                <span className="mt-1 line-clamp-2 text-xs font-semibold leading-snug">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Active Lesson Container */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Primary Lesson Flow */}
        <div className="lg:col-span-8 min-w-0 space-y-6">
          {/* 1. Lesson Header & Comprehension Level */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-semibold text-emerald-400">{lesson.chapterLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{lesson.estimatedMinutes} دقائق</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>درس مجاني مفتوح</span>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">مستوى الاستيعاب:</span>
                <span className={`font-bold tabular-nums ${comprehension.toneClass}`}>
                  {comprehension.label} ({comprehension.percent}%)
                </span>
              </div>
            </div>

            <h2 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
              {lesson.title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">{lesson.subtitle}</p>
          </div>

          {/* 2. Interactive 3D Model View for this Chapter */}
          <div className="space-y-2">
            <AkinciLabCanvas
              selectedPart={activePart}
              onSelectPart={(p) => setActivePart(p)}
              mode={activeLabMode}
              cameraPreset={lesson.cameraPreset}
              isPlaying={true}
              explodeAmount={0}
              angleOfAttackDeg={7}
              throttlePct={70}
              compact={true}
            />
          </div>

          {/* 3. Sequential Learning Steps */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5">
            <h3 className="font-display text-lg font-bold text-white mb-3">
              خطوات الدرس التفاعلية المتتابعة
            </h3>
            <div className="space-y-2.5">
              {lesson.steps.map((step, idx) => {
                const done = chapterProgress?.completedStepIds.includes(step.id) ?? false;
                const isCurrent = activeStepIdx === idx;
                return (
                  <div
                    key={step.id}
                    className={`rounded-lg border p-3.5 transition-colors ${
                      isCurrent
                        ? 'border-[#008B3D] bg-[#007229]/15'
                        : 'border-slate-800 bg-[#0B111A]/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleActivateStep(idx)}
                        className="flex-1 text-right font-semibold text-sm text-white hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        الخطوة {idx + 1}: {step.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleStep(lesson.id, step.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          done
                            ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/60'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {done ? 'مكتملة ✓' : 'تحديد كمكتملة'}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-300">
                      {step.summary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Detailed Arabic Scientific Explanation */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-5">
            <h3 className="font-display text-lg font-bold text-white border-b border-slate-800 pb-2.5">
              الشرح العلمي المفصل
            </h3>
            {lesson.sections.map((sec, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-base font-bold text-white">{sec.heading}</h4>
                  <span className="text-[11px] font-medium text-slate-400">
                    — {sec.factType === 'confirmed' ? 'معلومات عامة منشورة' : 'شرح علمي وهندسي عام'}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-300">{sec.body}</p>
              </div>
            ))}
          </div>

          {/* 5. Animated Interactive Diagram */}
          <LessonDiagram lessonId={lesson.id} />

          {/* 6. Interactive Chapter Quiz & Comprehension Assessment */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  اختبار الفصل التفاعلي وتقييم الاستيعاب
                </h3>
              </div>
              {chapterProgress?.quizSubmitted && chapterProgress.quizScore !== null && (
                <span className="text-sm font-bold text-emerald-400 tabular-nums">
                  النتيجة: {chapterProgress.quizScore}%
                </span>
              )}
            </div>

            <div className="space-y-5">
              {lesson.quiz.map((q, qIdx) => {
                const selectedOpt = chapterProgress?.quizAnswers?.[q.id];
                const showFeedback = chapterProgress?.quizSubmitted;
                const isCorrect = selectedOpt === q.correctIndex;

                return (
                  <div key={q.id} className="rounded-lg border border-slate-800 bg-[#0B111A]/70 p-4 space-y-3">
                    <p className="text-sm font-semibold text-white">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = selectedOpt === optIdx;
                        let optClass =
                          'border-slate-700 bg-[#131C29] text-slate-200 hover:border-slate-500';
                        if (showFeedback) {
                          if (optIdx === q.correctIndex) {
                            optClass = 'border-emerald-500 bg-emerald-950/40 text-emerald-200';
                          } else if (isPicked) {
                            optClass = 'border-red-500 bg-red-950/40 text-red-200';
                          }
                        } else if (isPicked) {
                          optClass = 'border-sky-500 bg-sky-950/40 text-white';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => onSelectQuizAnswer(lesson.id, q.id, optIdx)}
                            className={`w-full rounded-lg border px-3.5 py-2.5 text-right text-xs sm:text-sm transition-colors cursor-pointer ${optClass}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {showFeedback && (
                      <div
                        className={`rounded-md p-2.5 text-xs leading-relaxed ${
                          isCorrect
                            ? 'bg-emerald-950/30 text-emerald-200'
                            : 'bg-amber-950/30 text-amber-200'
                        }`}
                      >
                        <strong>{isCorrect ? 'إجابة صحيحة: ' : 'توضيح علمي: '}</strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleGradeQuiz}
                disabled={
                  Object.keys(chapterProgress?.quizAnswers ?? {}).length < lesson.quiz.length
                }
                className="rounded-lg bg-[#007229] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#008b3d] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                تحقق من الإجابات واحسب التقييم
              </button>

              <div className="text-xs text-slate-400">
                التقييم الحالي: <strong className={comprehension.toneClass}>{comprehension.label}</strong>
              </div>
            </div>
          </div>

          {/* 7. Lesson Navigation & Next Lesson Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <div>
              {prevLesson && (
                <button
                  type="button"
                  onClick={() => onSelectLesson(prevLesson.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>الدرس السابق: {prevLesson.title}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lesson.id === 9 && (
                <button
                  type="button"
                  onClick={onGoToSimulator}
                  className="rounded-lg border border-sky-500/50 bg-sky-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-sky-200 hover:bg-sky-900/50 cursor-pointer"
                >
                  افتح محاكاة الطيران المدني
                </button>
              )}

              {nextLesson ? (
                <button
                  type="button"
                  onClick={() => onSelectLesson(nextLesson.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#007229] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                >
                  <span>الدرس التالي: {nextLesson.title}</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoToCertificate}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#007229] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                >
                  <span>عرض الشهادة والإنجاز النهائي</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Side Column: Scientific Glossary & Comprehension Summary */}
        <aside className="lg:col-span-4 min-w-0 space-y-5">
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="h-4 w-4 text-sky-400" />
              <h3 className="font-display text-base font-bold text-white">المصطلحات العلمية</h3>
            </div>
            <div className="space-y-3">
              {lesson.glossary.map((term, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800 bg-[#0B111A]/75 p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <span className="text-sm font-bold text-white">{term.termAr}</span>
                    <span className="font-mono-tech text-[11px] text-sky-400">
                      {term.termEn}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {term.definition}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">تقييم مستوى الاستيعاب</h3>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0B111A]">
              <div
                className="h-full bg-[#008B3D] transition-all duration-300"
                style={{ width: `${comprehension.percent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>{comprehension.label}</span>
              <span className="font-mono-tech tabular-nums">{comprehension.percent}%</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              يُحسب الاستيعاب تلقائياً من إتمام الخطوات التفاعلية (40%) ونتيجة الاختبار العلمي
              للفصل (60%) ويُحفظ محلياً للعمل دون اتصال.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
};
