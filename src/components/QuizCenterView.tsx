import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  FileText,
  Lock,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  Trophy
} from 'lucide-react';
import { Course, EvaluatedAchievement, QuizResult } from '../types/lms';
import {
  formatTimeBn,
  toBengaliDigits
} from '../utils/lmsHelpers';
import {
  buildWrongAnswerFeedback,
  drawRandomPostAssessmentQuestions
} from '../utils/assessmentBank';
import {
  buildNextQuizResult,
  evaluateQuizRetryState
} from '../utils/quizRetryPolicy';
import { AchievementBadgeEmblem } from './AchievementBadgeEmblem';
import { QuizCelebrationOverlay } from './QuizCelebrationOverlay';

interface QuizCenterViewProps {
  courses: Course[];
  selectedCourseId: string;
  quizResults: Record<string, QuizResult>;
  achievements: EvaluatedAchievement[];
  canTakeQuiz?: boolean;
  unlockedCourseIds?: Set<string>;
  studyReviewTimestamps?: Record<string, number>;
  onSelectCourse: (courseId: string) => void;
  onCompleteQuiz: (result: QuizResult) => void;
  onResetRetryCycle?: (courseId: string) => void;
  onReviewCourse?: (courseId: string) => void;
  onReviewMaterials?: (courseId: string) => void;
  onOpenCertificate: (courseId: string) => void;
  onOpenAchievements: () => void;
  onOpenUpgradeModal?: () => void;
}

export const QuizCenterView: React.FC<QuizCenterViewProps> = ({
  courses,
  selectedCourseId,
  quizResults,
  achievements,
  canTakeQuiz = true,
  unlockedCourseIds,
  studyReviewTimestamps,
  onSelectCourse,
  onCompleteQuiz,
  onResetRetryCycle,
  onReviewCourse,
  onReviewMaterials,
  onOpenCertificate,
  onOpenAchievements,
  onOpenUpgradeModal
}) => {
  const course =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0];
  const isCourseLocked = Boolean(
    !canTakeQuiz || (unlockedCourseIds && course && !unlockedCourseIds.has(course.id))
  );

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedCourseId, setSubmittedCourseId] = useState<string | null>(
    null
  );
  const [attemptNonce, setAttemptNonce] = useState(0);
  const [autoSubmittedByTimeout, setAutoSubmittedByTimeout] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [celebrationData, setCelebrationData] = useState<{
    courseId: string;
    courseTitle: string;
    score: number;
    total: number;
    percentage: number;
  } | null>(null);

  const isSubmitted = submittedCourseId === course.id;
  const savedResult = quizResults[course.id];
  const retryEval = useMemo(
    () =>
      evaluateQuizRetryState(
        savedResult,
        nowMs,
        studyReviewTimestamps?.[course.id]
      ),
    [savedResult, nowMs, studyReviewTimestamps, course.id]
  );

  const questions = useMemo(
    () => drawRandomPostAssessmentQuestions(course, 10),
    [course, attemptNonce]
  );
  const totalDurationSeconds = Math.max(60, questions.length * 60);
  const [secondsLeft, setSecondsLeft] = useState<number>(totalDurationSeconds);
  const answeredCount = questions.filter(
    (q) => answers[q.id] !== undefined
  ).length;

  // Keep cooldown clock ticking every second while active
  useEffect(() => {
    if (!retryEval.isInCooldown) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [retryEval.isInCooldown]);

  // Reset quiz timer whenever switching courses or drawing a new random set
  useEffect(() => {
    setSecondsLeft(totalDurationSeconds);
    setAutoSubmittedByTimeout(false);
  }, [course.id, attemptNonce, totalDurationSeconds]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (isSubmitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
  };

  const submitQuiz = useCallback(
    (byTimeout = false) => {
      if (questions.length === 0 || isSubmitted) return;
      let correct = 0;
      questions.forEach((q) => {
        if (answers[q.id] === q.correctIndex) correct += 1;
      });
      const percentage = Math.round((correct / questions.length) * 100);
      const passed = percentage >= 60;
      const existing = quizResults[course.id];
      const submitNow = Date.now();

      const result = buildNextQuizResult({
        courseId: course.id,
        score: correct,
        total: questions.length,
        passed,
        existingResult: existing,
        nowMs: submitNow
      });

      setNowMs(submitNow);
      setAutoSubmittedByTimeout(byTimeout);
      onCompleteQuiz(result);
      setSubmittedCourseId(course.id);
      if (passed) {
        setCelebrationData({
          courseId: course.id,
          courseTitle: course.title,
          score: correct,
          total: questions.length,
          percentage
        });
      } else {
        setCelebrationData(null);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      answers,
      course.id,
      course.title,
      isSubmitted,
      onCompleteQuiz,
      questions,
      quizResults
    ]
  );

  const submitQuizRef = useRef(submitQuiz);
  submitQuizRef.current = submitQuiz;

  // Countdown tick while quiz is actively being taken (blocked when in cooldown/retry gate)
  useEffect(() => {
    if (
      isCourseLocked ||
      isSubmitted ||
      retryEval.isRetakeBlocked ||
      questions.length === 0
    ) {
      return;
    }
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [
    isCourseLocked,
    isSubmitted,
    retryEval.isRetakeBlocked,
    questions.length
  ]);

  // Auto-submit immediately when timer reaches 0
  useEffect(() => {
    if (
      secondsLeft === 0 &&
      !isCourseLocked &&
      !isSubmitted &&
      !retryEval.isRetakeBlocked &&
      questions.length > 0
    ) {
      submitQuizRef.current(true);
    }
  }, [
    secondsLeft,
    isCourseLocked,
    isSubmitted,
    retryEval.isRetakeBlocked,
    questions.length
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuiz(false);
  };

  const handleReset = () => {
    if (retryEval.isRetakeBlocked && !retryEval.canUnlockNewCycle) {
      return;
    }
    if (retryEval.isMaxRetriesReached && retryEval.canUnlockNewCycle) {
      onResetRetryCycle?.(course.id);
    }
    setAnswers({});
    setSubmittedCourseId(null);
    setAutoSubmittedByTimeout(false);
    setCelebrationData(null);
    setAttemptNonce((n) => n + 1);
  };

  const currentScore = questions.reduce(
    (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
    0
  );
  const currentPercentage =
    questions.length > 0
      ? Math.round((currentScore / questions.length) * 100)
      : 0;
  const currentPassed = currentPercentage >= 60;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/75">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-[#132219] tracking-tight">
            শিক্ষক দক্ষতা মূল্যায়ন (Post-Assessment) কুইজ কেন্দ্র
          </h1>
          <p className="text-sm sm:text-base text-[#3F5247]">
            প্রতিটি মডিউলের সমৃদ্ধ প্রশ্ন ব্যাংক থেকে সবার জন্য আলাদাভাবে র্যান্ডম ১০টি বহুনির্বাচনী প্রশ্ন নির্বাচিত হয়। ন্যূনতম ৬০% (৬/১০) নম্বর অর্জন করলে CPD প্রশিক্ষণ সার্টিফিকেট আনলক হবে।
          </p>
        </div>

        {!isCourseLocked && !isSubmitted && !retryEval.isRetakeBlocked && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer"
          >
            <Shuffle className="w-4 h-4 text-[#15803D]" />
            <span>নতুন ১০টি র্যান্ডম প্রশ্ন</span>
          </button>
        )}
      </div>

      {/* Course Selector Segmented Control */}
      <div className="flex flex-wrap items-center gap-2 p-2 glass-well rounded-2xl">
        {courses.map((c) => {
          const isActive = c.id === course.id;
          const res = quizResults[c.id];
          const lockedItem = Boolean(
            !canTakeQuiz || (unlockedCourseIds && !unlockedCourseIds.has(c.id))
          );
          const itemRetry = evaluateQuizRetryState(
            res,
            nowMs,
            studyReviewTimestamps?.[c.id]
          );
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onSelectCourse(c.id);
                setAnswers({});
                setSubmittedCourseId(null);
                setAutoSubmittedByTimeout(false);
                setCelebrationData(null);
                setAttemptNonce((n) => n + 1);
              }}
              className={`flex-1 min-w-[200px] px-4 py-2.5 text-left rounded-xl transition-all cursor-pointer ${
                isActive
                  ? 'btn-3d-glass text-[#132219]'
                  : 'text-[#3F5247] hover:text-[#132219] hover:bg-white/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold truncate">{c.title}</span>
                {lockedItem && (
                  <Lock className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                )}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#3F5247] mt-0.5">
                {lockedItem
                  ? 'প্রো প্ল্যান প্রয়োজন'
                  : res
                    ? res.passed
                      ? `উত্তীর্ণ · ${toBengaliDigits(res.percentage)}%`
                      : itemRetry.isInCooldown
                        ? `কুলডাউন: ${formatTimeBn(itemRetry.cooldownRemainingSec)} · ${toBengaliDigits(itemRetry.failedAttempts)}/${toBengaliDigits(itemRetry.maxRetries)}`
                        : `সর্বশেষ: ${toBengaliDigits(res.percentage)}% · চেষ্টা ${toBengaliDigits(itemRetry.failedAttempts)}/${toBengaliDigits(itemRetry.maxRetries)}`
                    : 'এখনো অংশগ্রহণ করা হয়নি'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Saved Best Score Notice when not currently viewing submission */}
      {!isSubmitted && savedResult && (
        <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            {savedResult.passed ? (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0" />
            )}
            <span>
              এই কোর্সে আপনার পূর্ববর্তী ফলাফল:{' '}
              <strong className="font-mono tabular-nums">
                {toBengaliDigits(savedResult.score)}/{toBengaliDigits(savedResult.total)} ({toBengaliDigits(savedResult.percentage)}%)
              </strong>{' '}
              — {savedResult.passed ? 'উত্তীর্ণ' : 'পুনরায় চেষ্টা প্রয়োজন'}
            </span>
          </div>
          {savedResult.passed && (
            <button
              type="button"
              onClick={() => onOpenCertificate(course.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>সার্টিফিকেট দেখুন</span>
            </button>
          )}
        </div>
      )}

      {/* Submission Result Summary Card */}
      {isSubmitted && (
        <div
          className={`glass-surface rounded-2xl p-6 space-y-4 ${
            currentPassed ? 'ring-1 ring-[#15803D]/35' : 'ring-1 ring-[#D97706]/35'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {currentPassed ? (
                <CheckCircle2 className="w-7 h-7 text-[#15803D] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-7 h-7 text-[#D97706] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#3F5247]">
                  {autoSubmittedByTimeout
                    ? 'নির্ধারিত সময় শেষ · স্বয়ংক্রিয়ভাবে জমা হয়েছে'
                    : currentPassed
                      ? 'অভিনন্দন · কুইজে উত্তীর্ণ'
                      : 'পুনরায় চেষ্টা করুন · ন্যূনতম ৬০% প্রয়োজন'}
                </div>
                <h2 className="text-2xl font-bold text-[#132219] font-mono tabular-nums">
                  আপনার স্কোর: {toBengaliDigits(currentScore)} /{' '}
                  {toBengaliDigits(questions.length)} ({toBengaliDigits(currentPercentage)}%)
                </h2>
                {autoSubmittedByTimeout && (
                  <p className="text-xs font-medium text-[#B45309]">
                    ১০ মিনিটের সময়সীমা শেষ হয়ে যাওয়ায় উত্তর দেওয়া প্রশ্নগুলোর ভিত্তিতে ফলাফল নির্ধারণ করা হয়েছে।
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {currentPassed || !retryEval.isRetakeBlocked ? (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#15803D]" />
                  <span>পুনরায় পরীক্ষা দিন</span>
                </button>
              ) : retryEval.canUnlockNewCycle ? (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>নতুন প্রচেষ্টা সাইকেল শুরু করুন</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#92400E] bg-[#FEF3C7]/85 border border-[#F59E0B]/40 rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-not-allowed"
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="font-mono tabular-nums">
                    রিটেক লক ({formatTimeBn(retryEval.cooldownRemainingSec)})
                  </span>
                </button>
              )}

              {currentPassed && (
                <button
                  type="button"
                  onClick={() => onOpenCertificate(course.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>সার্টিফিকেট সংগ্রহ করুন</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Retry Policy, Cooldown & Study Material Review Prompt on Failure */}
          {!currentPassed && (
            <div className="rounded-xl bg-[#FFFBEB]/90 border border-[#FDE68A] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#92400E]">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-[#D97706]" />
                  <span>
                    {retryEval.isMaxRetriesReached
                      ? `সর্বোচ্চ প্রচেষ্টা সীমা (${toBengaliDigits(retryEval.failedAttempts)}/${toBengaliDigits(retryEval.maxRetries)}) পূর্ণ হয়েছে`
                      : `অধ্যয়ন বিরতি ও পুনরায় চেষ্টা (${toBengaliDigits(retryEval.failedAttempts)}/${toBengaliDigits(retryEval.maxRetries)} প্রচেষ্টা ব্যবহৃত)`}
                  </span>
                </div>

                {retryEval.isInCooldown && (
                  <span className="text-xs font-mono tabular-nums font-bold text-[#B45309] bg-white/80 px-3 py-1 rounded-lg border border-[#FDE68A]">
                    অপেক্ষা করুন: {formatTimeBn(retryEval.cooldownRemainingSec)}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[#78350F] leading-relaxed">
                {retryEval.isMaxRetriesReached
                  ? retryEval.canUnlockNewCycle
                    ? 'আপনি কুলডাউন অথবা স্টাডি ম্যাটেরিয়াল রিভিউ সম্পন্ন করেছেন! এখন নতুন ৩টি সুযোগের সাইকেলে পুনরায় পরীক্ষা দিতে পারবেন।'
                    : 'ভালো প্রস্তুতির জন্য সর্বোচ্চ ৩ বার অনুত্তীর্ণ হওয়ার পর পরবর্তী সাইকেল শুরু করতে কোর্সের পাঠ ও স্টাডি ম্যাটেরিয়াল রিভিউ করুন অথবা কুলডাউন শেষ হওয়া পর্যন্ত অপেক্ষা করুন।'
                  : `তাৎক্ষণিক পুনরায় পরীক্ষা না দিয়ে নিচের ভুল উত্তরের ব্যাখ্যা এবং কোর্সের পাঠ/উপকরণ রিভিউ করার জন্য সংক্ষিপ্ত বিরতি দেওয়া হয়েছে (আরও ${toBengaliDigits(retryEval.retriesRemaining)}টি সুযোগ বাকি আছে)।`}
              </p>

              {retryEval.isInCooldown && retryEval.cooldownTotalSec > 0 && (
                <div className="w-full h-1.5 rounded-full bg-[#FDE68A] overflow-hidden">
                  <div
                    className="h-full bg-[#D97706] transition-transform duration-500 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(
                        0,
                        Math.min(
                          1,
                          retryEval.cooldownRemainingSec /
                            retryEval.cooldownTotalSec
                        )
                      )})`
                    }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {onReviewCourse && (
                  <button
                    type="button"
                    onClick={() => onReviewCourse(course.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] bg-white hover:bg-white/80 border border-[#D97706]/30 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>কোর্স ভিডিও ও পাঠ রিভিউ করুন</span>
                  </button>
                )}
                {onReviewMaterials && (
                  <button
                    type="button"
                    onClick={() => onReviewMaterials(course.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] bg-white hover:bg-white/80 border border-[#D97706]/30 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>স্টাডি ম্যাটেরিয়াল পড়ুন</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {(() => {
            const unlockedNow = achievements.filter((a) => a.status.unlocked);
            if (unlockedNow.length === 0) return null;
            return (
              <div className="pt-4 border-t border-white/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Trophy className="w-4 h-4 text-[#B45309] shrink-0" />
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-semibold text-[#132219]">
                      অর্জিত ব্যাজ ({toBengaliDigits(unlockedNow.length)}):
                    </span>
                    {unlockedNow.slice(0, 3).map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1.5 text-xs text-[#2C3E33] font-medium"
                      >
                        <AchievementBadgeEmblem
                          iconKey={b.iconKey}
                          tier={b.tier}
                          unlocked={true}
                          size="sm"
                        />
                        <span className="font-display font-semibold">
                          {b.titleEn}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAchievements}
                  className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  সব অর্জন দেখুন →
                </button>
              </div>
            );
          })()}

          {(() => {
            const wrongItems = questions
              .map((q, idx) => ({ q, idx, chosenIdx: answers[q.id] }))
              .filter(
                (item) =>
                  item.chosenIdx === undefined ||
                  item.chosenIdx !== item.q.correctIndex
              );

            if (wrongItems.length === 0) {
              return (
                <div className="pt-4 border-t border-white/75 flex items-center gap-2 text-xs sm:text-sm font-medium text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>চমৎকার! আপনার সবগুলো উত্তরই সঠিক হয়েছে।</span>
                </div>
              );
            }

            return (
              <div className="pt-4 border-t border-white/75 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#132219]">
                    ভুল বা উত্তরহীন প্রশ্নের পর্যালোচনা ও সঠিক উত্তর ({toBengaliDigits(wrongItems.length)}টি)
                  </h3>
                  <span className="text-xs text-[#3F5247]">
                    কেন ভুল হয়েছে ও সঠিক উত্তর নিচে দেখুন
                  </span>
                </div>
                <div className="space-y-3">
                  {wrongItems.map(({ q, idx, chosenIdx }) => {
                    const isUnanswered = chosenIdx === undefined;
                    const chosenText = isUnanswered
                      ? 'সময় শেষ হওয়ায় উত্তর দেওয়া হয়নি'
                      : (q.options[chosenIdx] ?? '');
                    const correctText = q.options[q.correctIndex] ?? '';
                    const fb = buildWrongAnswerFeedback(
                      chosenText,
                      correctText,
                      q.explanation
                    );
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl bg-white/75 border border-red-200/80 p-4 space-y-2 text-xs sm:text-sm"
                      >
                        <div className="font-bold text-[#132219]">
                          <span className="font-mono text-[#DC2626] mr-1.5">
                            প্রশ্ন {idx < 9 ? '০' : ''}{toBengaliDigits(idx + 1)}.
                          </span>
                          {q.question}
                        </div>
                        <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[#991B1B] space-y-1">
                          <div>
                            <strong>{isUnanswered ? 'স্থিতি:' : 'আপনার উত্তর (ভুল):'}</strong>{' '}
                            {chosenText}
                          </div>
                          <div>
                            <strong>{isUnanswered ? 'কারণ:' : 'কেন ভুল:'}</strong>{' '}
                            {isUnanswered
                              ? 'নির্ধারিত সময়সীমার মধ্যে এই প্রশ্নটির উত্তর নির্বাচন করা হয়নি।'
                              : fb.whyWrong}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-2 text-[#14532D] space-y-1">
                          <div>
                            <strong>সঠিক উত্তর:</strong> {fb.correctOption}
                          </div>
                          <div>
                            <strong>ব্যাখ্যা:</strong> {fb.explanation}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Questions Form or Upgrade Lock */}
      {isCourseLocked ? (
        <div className="glass-surface rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl glass-3d-icon-well flex items-center justify-center mx-auto text-[#B45309]">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-bold text-[#132219]">
              এই মডিউলের কুইজ আনলক করতে প্রো প্ল্যান প্রয়োজন
            </h2>
            <p className="text-xs sm:text-sm text-[#3F5247]">
              {!canTakeQuiz
                ? 'ফ্রি ট্রায়াল নীতিমালায় বর্তমানে কুইজ সীমিত রয়েছে। ১,০০০ টাকায় ১ বছরের ফুল এক্সেস নিলে সব মডিউলের মূল্যায়ন কুইজ উন্মুক্ত হবে।'
                : 'ফ্রি ট্রায়ালে কেবল প্রথম কয়েকটি মডিউলের কুইজ উন্মুক্ত থাকে। ১,০০০ টাকায় ১ বছরের ফুল এক্সেস নিয়ে এই মডিউলের কুইজ দিন।'}
            </p>
          </div>
          {onOpenUpgradeModal && (
            <button
              type="button"
              onClick={onOpenUpgradeModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>১,০০০ টাকায় ফুল এক্সেস নিন</span>
            </button>
          )}
        </div>
      ) : !isSubmitted && retryEval.isRetakeBlocked ? (
        <div className="glass-surface rounded-2xl p-8 sm:p-10 space-y-6 ring-1 ring-[#D97706]/40">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center shrink-0 text-[#B45309]">
                {retryEval.canUnlockNewCycle ? (
                  <CheckCircle2 className="w-6 h-6 text-[#15803D]" />
                ) : (
                  <Clock className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#B45309]">
                  {retryEval.isMaxRetriesReached
                    ? `সর্বোচ্চ প্রচেষ্টা সীমা (${toBengaliDigits(retryEval.failedAttempts)}/${toBengaliDigits(retryEval.maxRetries)})`
                    : `পুনরায় পরীক্ষার বিরতি · প্রচেষ্টা ${toBengaliDigits(retryEval.failedAttempts)}/${toBengaliDigits(retryEval.maxRetries)}`}
                </div>
                <h2 className="text-xl font-bold text-[#132219]">
                  {retryEval.canUnlockNewCycle
                    ? 'স্টাডি রিভিউ / বিরতি সম্পন্ন — নতুন সাইকেলে পরীক্ষা দিতে প্রস্তুত!'
                    : retryEval.isMaxRetriesReached
                      ? 'পরবর্তী পরীক্ষার আগে কোর্স ম্যাটেরিয়াল রিভিউ করুন'
                      : 'পুনরায় পরীক্ষার আগে সংক্ষিপ্ত অধ্যয়ন বিরতি চলছে'}
                </h2>
                <p className="text-xs sm:text-sm text-[#3F5247] leading-relaxed max-w-2xl">
                  {retryEval.canUnlockNewCycle
                    ? 'আপনি পূর্ববর্তী প্রচেষ্টার পর প্রয়োজনীয় অধ্যয়ন পর্যালোচনা বা বিরতি সম্পন্ন করেছেন। এখন নতুন ৩টি সুযোগের সাইকেলে পুনরায় মূল্যায়ন কুইজ দিতে পারেন।'
                    : retryEval.isMaxRetriesReached
                      ? 'এই মডিউলে সর্বোচ্চ ৩ বার অনুত্তীর্ণ হওয়ায় কুইজটি সাময়িকভাবে স্থগিত রয়েছে। কোর্সের ভিডিও লেসন বা স্টাডি ম্যাটেরিয়াল রিভিউ করলে অথবা কুলডাউন শেষ হলে নতুন সাইকেল আনলক হবে।'
                      : 'উত্তীর্ণ হতে ন্যূনতম ৬০% (৬/১০) প্রয়োজন। বিরতির এই সময়ে কোর্সের লেসন ও নোটগুলো আরেকবার দেখে নিলে পরবর্তী চেষ্টায় সহজেই উত্তীর্ণ হতে পারবেন।'}
                </p>
              </div>
            </div>

            {retryEval.isInCooldown && !retryEval.canUnlockNewCycle && (
              <div className="glass-well px-4 py-3 rounded-xl text-center shrink-0">
                <div className="text-[11px] font-semibold text-[#3F5247]">
                  অবশিষ্ট কুলডাউন
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309]">
                  {formatTimeBn(retryEval.cooldownRemainingSec)}
                </div>
              </div>
            )}
          </div>

          {retryEval.isInCooldown &&
            !retryEval.canUnlockNewCycle &&
            retryEval.cooldownTotalSec > 0 && (
              <div className="w-full h-2 rounded-full bg-black/10 overflow-hidden">
                <div
                  className="h-full bg-[#D97706] transition-transform duration-500 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(
                      0,
                      Math.min(
                        1,
                        retryEval.cooldownRemainingSec /
                          retryEval.cooldownTotalSec
                      )
                    )})`
                  }}
                />
              </div>
            )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/75">
            <div className="flex flex-wrap items-center gap-2.5">
              {onReviewCourse && (
                <button
                  type="button"
                  onClick={() => onReviewCourse(course.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#15803D]" />
                  <span>কোর্স ভিডিও ও পাঠ রিভিউ করুন</span>
                </button>
              )}
              {onReviewMaterials && (
                <button
                  type="button"
                  onClick={() => onReviewMaterials(course.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#15803D]" />
                  <span>স্টাডি ম্যাটেরিয়াল লাইব্রেরি</span>
                </button>
              )}
            </div>

            {retryEval.canUnlockNewCycle ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>নতুন প্রচেষ্টা সাইকেলে পরীক্ষা দিন</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#92400E] bg-[#FEF3C7]/85 border border-[#F59E0B]/40 rounded-xl whitespace-nowrap shrink-0 cursor-not-allowed"
              >
                <Lock className="w-4 h-4" />
                <span className="font-mono tabular-nums">
                  আনলক হতে বাকি: {formatTimeBn(retryEval.cooldownRemainingSec)}
                </span>
              </button>
            )}
          </div>
        </div>
      ) : questions.length === 0 ? (
        <div className="glass-surface rounded-2xl p-8 text-center space-y-2">
          <h2 className="text-base font-bold text-[#132219]">
            এই কোর্সে এখনো কোনো কুইজ প্রশ্ন যুক্ত করা হয়নি
          </h2>
          <p className="text-sm text-[#3F5247]">
            অ্যাডমিন প্যানেল থেকে কোর্সটি সম্পাদনা করে বহুনির্বাচনী প্রশ্ন যুক্ত করা যাবে।
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Sticky Countdown Timer & Progress Bar while Quiz is Active */}
          {!isSubmitted && (() => {
            const pctLeft = Math.max(
              0,
              Math.min(100, (secondsLeft / totalDurationSeconds) * 100)
            );
            const isCritical = secondsLeft <= 60;
            const isWarning = !isCritical && secondsLeft <= 120;
            const toneRing = isCritical
              ? 'ring-2 ring-[#DC2626]/60 bg-[#FEF2F2]/95'
              : isWarning
                ? 'ring-2 ring-[#D97706]/55 bg-[#FFFBEB]/95'
                : 'ring-1 ring-[#15803D]/30 bg-white/90';
            const timeTextClass = isCritical
              ? 'text-[#DC2626]'
              : isWarning
                ? 'text-[#B45309]'
                : 'text-[#15803D]';
            const barFillClass = isCritical
              ? 'bg-[#DC2626]'
              : isWarning
                ? 'bg-[#D97706]'
                : 'bg-[#15803D]';

            return (
              <div
                className={`sticky top-20 z-20 rounded-2xl p-4 backdrop-blur-md shadow-sm space-y-2.5 transition-colors ${toneRing}`}
                role="timer"
                aria-live="polite"
                aria-label="মূল্যায়ন কুইজ অবশিষ্ট সময়"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock
                      className={`w-5 h-5 shrink-0 ${timeTextClass} ${
                        isCritical ? 'animate-pulse' : ''
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold text-[#132219]">
                        অবশিষ্ট সময় (সময়-ব্যবস্থাপনা অনুশীলন)
                      </div>
                      <div className={`text-[11px] font-medium ${timeTextClass}`}>
                        {isCritical
                          ? 'শেষ ১ মিনিট · সময় শেষ হলে কুইজ স্বয়ংক্রিয়ভাবে জমা হবে!'
                          : isWarning
                            ? 'সময় দ্রুত ফুরিয়ে আসছে — বাকি প্রশ্নগুলো সম্পন্ন করুন'
                            : 'মোট ১০ মিনিট সময়সীমা · নির্ধারিত সময়ে সব প্রশ্নের উত্তর দিন'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-xs font-mono tabular-nums text-[#3F5247]">
                      উত্তর: {toBengaliDigits(answeredCount)}/{toBengaliDigits(questions.length)}
                    </span>
                    <span
                      className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${timeTextClass}`}
                    >
                      {formatTimeBn(secondsLeft)}
                    </span>
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-black/10 overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-500 origin-left ${barFillClass}`}
                    style={{ transform: `scaleX(${pctLeft / 100})` }}
                  />
                </div>
              </div>
            );
          })()}

          {questions.map((q, qIdx) => {
            const userChoice = answers[q.id];
            return (
              <fieldset
                key={q.id}
                className="glass-surface rounded-2xl p-6 space-y-4"
              >
                <legend className="text-base font-bold text-[#132219] leading-snug float-left w-full mb-2">
                  <span className="font-mono tabular-nums text-[#15803D] mr-2">
                    প্রশ্ন {qIdx < 9 ? '০' : ''}{toBengaliDigits(qIdx + 1)}.
                  </span>
                  {q.question}
                </legend>
                <div className="clear-both space-y-2.5">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = userChoice === optIdx;
                    const isCorrectOpt = q.correctIndex === optIdx;

                    let optionStyle =
                      'glass-well text-[#2C3E33] hover:bg-white/75';
                    if (isSubmitted) {
                      if (isCorrectOpt) {
                        optionStyle =
                          'bg-[#ECF2ED]/90 border border-[#15803D] text-[#132219] font-semibold';
                      } else if (isSelected && !isCorrectOpt) {
                        optionStyle =
                          'bg-[#FEF2F2]/90 border border-[#DC2626] text-[#991B1B]';
                      } else {
                        optionStyle = 'bg-white/55 border border-white/75 text-[#3F5247]';
                      }
                    } else if (isSelected) {
                      optionStyle =
                        'bg-[#ECF2ED]/90 border border-[#15803D] text-[#132219] font-semibold shadow-sm';
                    }

                    return (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-3 p-3.5 rounded-xl transition-all min-h-[46px] ${
                          isSubmitted ? 'cursor-default' : 'cursor-pointer'
                        } ${optionStyle}`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={isSelected}
                          disabled={isSubmitted}
                          onChange={() => handleSelectOption(q.id, optIdx)}
                          className="w-4 h-4 accent-[#15803D] shrink-0"
                        />
                        <span className="text-sm flex-1">{opt}</span>
                        {isSubmitted && isCorrectOpt && (
                          <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>সঠিক উত্তর</span>
                          </span>
                        )}
                        {isSubmitted && isSelected && !isCorrectOpt && (
                          <span className="text-xs font-semibold text-[#DC2626] inline-flex items-center gap-1 shrink-0">
                            <AlertCircle className="w-4 h-4" />
                            <span>ভুল উত্তর</span>
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                {isSubmitted && (
                  userChoice === undefined ? (
                    <div className="p-3.5 rounded-xl bg-[#FEF2F2]/75 border border-[#FECACA] text-xs sm:text-sm space-y-1.5 leading-relaxed">
                      <div className="text-[#991B1B]">
                        <strong>উত্তর দেওয়া হয়নি: </strong>
                        সময় শেষ হওয়ায় এই প্রশ্নটির উত্তর নির্বাচন করা হয়নি।
                      </div>
                      <div className="text-[#14532D]">
                        <strong>সঠিক উত্তর: </strong>
                        {q.options[q.correctIndex]} — {q.explanation}
                      </div>
                    </div>
                  ) : userChoice !== q.correctIndex ? (
                    (() => {
                      const fb = buildWrongAnswerFeedback(
                        q.options[userChoice] ?? '',
                        q.options[q.correctIndex] ?? '',
                        q.explanation
                      );
                      return (
                        <div className="p-3.5 rounded-xl bg-[#FEF2F2]/75 border border-[#FECACA] text-xs sm:text-sm space-y-1.5 leading-relaxed">
                          <div className="text-[#991B1B]">
                            <strong>কেন আপনার উত্তরটি ভুল: </strong>
                            {fb.whyWrong}
                          </div>
                          <div className="text-[#14532D]">
                            <strong>সঠিক উত্তর: </strong>
                            {fb.correctOption} — {fb.explanation}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="p-3.5 rounded-xl glass-well text-xs sm:text-sm text-[#2C3E33] leading-relaxed">
                      <strong className="text-[#15803D]">সঠিক উত্তর · ব্যাখ্যা: </strong>
                      {q.explanation}
                    </div>
                  )
                )}
              </fieldset>
            );
          })}

          {!isSubmitted && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <span className="text-sm font-mono tabular-nums text-[#3F5247]">
                উত্তর দেওয়া হয়েছে: {toBengaliDigits(answeredCount)} /{' '}
                {toBengaliDigits(questions.length)}
              </span>
              <button
                type="submit"
                disabled={answeredCount < questions.length}
                className="px-6 py-3 text-sm font-semibold btn-3d-emerald disabled:opacity-50 disabled:cursor-not-allowed rounded-xl min-h-[46px] cursor-pointer"
              >
                {answeredCount < questions.length
                  ? `সবগুলো প্রশ্নের উত্তর দিন (${toBengaliDigits(questions.length - answeredCount)}টি বাকি)`
                  : 'কুইজ জমা দিন ও ফলাফল দেখুন'}
              </button>
            </div>
          )}
        </form>
      )}

      <QuizCelebrationOverlay
        isOpen={Boolean(celebrationData && celebrationData.courseId === course.id)}
        courseTitle={celebrationData?.courseTitle ?? course.title}
        score={celebrationData?.score ?? currentScore}
        total={celebrationData?.total ?? questions.length}
        percentage={celebrationData?.percentage ?? currentPercentage}
        achievements={achievements}
        onClose={() => setCelebrationData(null)}
        onOpenCertificate={() => {
          const targetId = celebrationData?.courseId ?? course.id;
          setCelebrationData(null);
          onOpenCertificate(targetId);
        }}
      />
    </section>
  );
};
