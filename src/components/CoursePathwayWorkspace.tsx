import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  FileCheck2,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Upload
} from 'lucide-react';
import {
  AssignmentArtifactType,
  AssignmentSubmissionRecord,
  CertificationPathwayProgress,
  Course,
  EvaluatedAchievement,
  InteractiveLearningResult,
  PathwayStepId,
  PracticalAssignmentSubmission,
  PreAssessmentResult,
  QuizResult
} from '../types/lms';
import {
  buildAssignmentTemplate,
  CoursePathwayStatus,
  downloadPracticalAssignmentTxt
} from '../utils/pathwayHelpers';
import {
  buildWrongAnswerFeedback,
  drawRandomPreAssessmentQuestions
} from '../utils/assessmentBank';
import { toBengaliDigits } from '../utils/lmsHelpers';
import { AchievementBadgeEmblem } from './AchievementBadgeEmblem';
import { InteractiveLearningLab } from './InteractiveLearningLab';

export const PATHWAY_STEPS: {
  id: PathwayStepId;
  numBn: string;
  shortTitle: string;
  subtitle: string;
}[] = [
  {
    id: 'pre-assessment',
    numBn: '০১',
    shortTitle: 'Pre-Assessment',
    subtitle: 'প্রশিক্ষণ পূর্ব দক্ষতা যাচাই'
  },
  {
    id: 'video-lessons',
    numBn: '০২',
    shortTitle: 'Video Lessons',
    subtitle: '১–৫ মি. Micro Learning'
  },
  {
    id: 'interactive-learning',
    numBn: '০৩',
    shortTitle: 'Interactive Learning',
    subtitle: 'কুইজ, Drag & Drop, সিনারিও'
  },
  {
    id: 'practical-assignment',
    numBn: '০৪',
    shortTitle: 'Practical Assignment',
    subtitle: 'Lesson Plan · Worksheet · Digital'
  },
  {
    id: 'certification',
    numBn: '০৫',
    shortTitle: 'Post-Assessment & Cert',
    subtitle: 'চূড়ান্ত মূল্যায়ন, ব্যাজ ও সনদ'
  }
];

interface PathwayStepperHeaderProps {
  activeStep: PathwayStepId;
  status: CoursePathwayStatus;
  onSelectStep: (step: PathwayStepId) => void;
}

export const PathwayStepperHeader: React.FC<PathwayStepperHeaderProps> = ({
  activeStep,
  status,
  onSelectStep
}) => {
  const pct = Math.round((status.completedSteps / status.totalSteps) * 100);

  const stepIcon = (id: PathwayStepId, done: boolean, isCurrent: boolean) => {
    if (done) {
      return <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />;
    }
    const cls = `w-4 h-4 shrink-0 ${isCurrent ? 'text-[#15803D]' : 'text-[#3F5247]'}`;
    switch (id) {
      case 'pre-assessment':
        return <Compass className={cls} />;
      case 'video-lessons':
        return <PlayCircle className={cls} />;
      case 'interactive-learning':
        return <Layers className={cls} />;
      case 'practical-assignment':
        return <FileText className={cls} />;
      case 'certification':
        return <Award className={cls} />;
    }
  };

  return (
    <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#15803D]">
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Smart Teacher Certification Pathway · ৫-ধাপ কাঠামো</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums font-semibold text-[#132219]">
            সম্পন্ন: {toBengaliDigits(status.completedSteps)}/{toBengaliDigits(status.totalSteps)} ধাপ ({toBengaliDigits(pct)}%)
          </span>
          <div className="w-24 h-2 glass-well rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#15803D] to-[#22C55E] transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
        </div>
      </div>

      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
        role="tablist"
        aria-label="Smart Teacher Certification Pathway ধাপসমূহ"
      >
        {PATHWAY_STEPS.map((step) => {
          const isCurrent = activeStep === step.id;
          const isDone = status.stepStatus[step.id];
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => onSelectStep(step.id)}
              className={`text-left p-3 rounded-xl transition-all cursor-pointer flex items-start gap-2.5 ${
                isCurrent
                  ? 'bg-white/95 ring-2 ring-[#15803D] shadow-sm'
                  : isDone
                    ? 'bg-[#DCFCE7]/55 border border-[#15803D]/25 hover:bg-white/80'
                    : 'glass-well hover:bg-white/75'
              }`}
            >
              <div className="mt-0.5">{stepIcon(step.id, isDone, isCurrent)}</div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono tabular-nums font-bold text-[#15803D]">
                  ধাপ {step.numBn} {isDone ? '· সম্পন্ন' : ''}
                </div>
                <div className="text-xs font-bold text-[#132219] truncate">
                  {step.shortTitle}
                </div>
                <div className="text-[11px] text-[#3F5247] leading-snug">
                  {step.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface PreAssessmentStepProps {
  course: Course;
  savedResult?: PreAssessmentResult;
  onSavePreAssessment: (result: PreAssessmentResult) => void;
  onNextStep: () => void;
}

export const PreAssessmentStepView: React.FC<PreAssessmentStepProps> = ({
  course,
  savedResult,
  onSavePreAssessment,
  onNextStep
}) => {
  const [attemptNonce, setAttemptNonce] = useState(0);
  const questions = useMemo(
    () => drawRandomPreAssessmentQuestions(course, 5),
    [course, attemptNonce]
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showReview, setShowReview] = useState<boolean>(Boolean(savedResult));
  const [submittedSnapshot, setSubmittedSnapshot] = useState<{
    questions: typeof questions;
    answers: Record<string, number>;
  } | null>(null);
  const prevCourseIdRef = useRef(course.id);
  const prevSavedRef = useRef(savedResult);

  useEffect(() => {
    if (prevCourseIdRef.current !== course.id) {
      prevCourseIdRef.current = course.id;
      prevSavedRef.current = savedResult;
      setAnswers({});
      setSubmittedSnapshot(null);
      setShowReview(Boolean(savedResult));
      return;
    }
    if (!prevSavedRef.current && savedResult) {
      setShowReview(true);
    }
    prevSavedRef.current = savedResult;
  }, [course.id, savedResult]);

  const handleShuffleQuestions = () => {
    setAnswers({});
    setSubmittedSnapshot(null);
    setAttemptNonce((n) => n + 1);
  };

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let score = 0;
    questions.forEach((q) => {
      if (answers[q.id] === q.correctIndex) score += 1;
    });
    const percentage = Math.round((score / questions.length) * 100);
    const readinessLabel =
      percentage >= 80
        ? 'উচ্চ পূর্বজ্ঞান (গভীর অনুশীলনের জন্য প্রস্তুত)'
        : percentage >= 40
          ? 'মধ্যম প্রস্তুতি (মাইক্রো-ভিডিওতে মূল কৌশল ঝালিয়ে নিন)'
          : 'প্রারম্ভিক ভিত্তি (প্রতিটি মাইক্রো-লেসন ধাপে ধাপে দেখুন)';

    setSubmittedSnapshot({
      questions: [...questions],
      answers: { ...answers }
    });
    onSavePreAssessment({
      courseId: course.id,
      score,
      total: questions.length,
      percentage,
      readinessLabel,
      completedAt: new Date().toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    });
    setShowReview(true);
  };

  return (
    <div className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/75">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#15803D]">
            ধাপ ০১ · Pre-Assessment (৫ প্রশ্নের র্যান্ডম ডায়াগনস্টিক যাচাই)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#132219]">
            প্রশিক্ষণ শুরুর আগে আপনার প্রাথমিক ধারণা যাচাই করুন
          </h2>
          <p className="text-sm text-[#3F5247]">
            প্রশ্ন ব্যাংক থেকে র্যান্ডমভাবে নির্বাচিত এই ৫টি ডায়াগনস্টিক প্রশ্ন আপনার বর্তমান অবস্থান চিহ্নিত করবে এবং ভিডিও লেসন শেষে অগ্রগতির তুলনা দেখাবে।
          </p>
        </div>

        {savedResult && showReview ? (
          <button
            type="button"
            onClick={() => {
              setAnswers({});
              setSubmittedSnapshot(null);
              setShowReview(false);
              setAttemptNonce((n) => n + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#15803D]" />
            <span>নতুন প্রশ্নে পুনরায় যাচাই</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleShuffleQuestions}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#15803D]" />
            <span>নতুন ৫টি র্যান্ডম প্রশ্ন</span>
          </button>
        )}
      </div>

      {savedResult && showReview ? (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl glass-well ring-1 ring-[#15803D]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Pre-Assessment সম্পন্ন · {savedResult.completedAt}</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
                প্রাথমিক স্কোর: {toBengaliDigits(savedResult.score)}/{toBengaliDigits(savedResult.total)} ({toBengaliDigits(savedResult.percentage)}%)
              </div>
              <div className="text-sm font-medium text-[#2C3E33]">
                {savedResult.readinessLabel}
              </div>
            </div>

            <button
              type="button"
              onClick={onNextStep}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              <span>ধাপ ০২: Video Lessons শুরু করুন</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {submittedSnapshot && (() => {
            const wrongPre = submittedSnapshot.questions
              .map((q, idx) => ({
                q,
                idx,
                chosenIdx: submittedSnapshot.answers[q.id]
              }))
              .filter(
                (item) =>
                  item.chosenIdx !== undefined &&
                  item.chosenIdx !== item.q.correctIndex
              );

            if (wrongPre.length === 0) {
              return (
                <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs sm:text-sm font-medium text-[#14532D] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
                  <span>অভিনন্দন! Pre-Assessment-এর সবগুলো প্রশ্নের উত্তর সঠিক হয়েছে।</span>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#132219]">
                  ভুল উত্তরের পর্যালোচনা ও সঠিক উত্তর ({toBengaliDigits(wrongPre.length)}টি)
                </h3>
                <div className="space-y-3">
                  {wrongPre.map(({ q, idx, chosenIdx }) => {
                    const chosenText = q.options[chosenIdx] ?? '';
                    const correctText = q.options[q.correctIndex] ?? '';
                    const fb = buildWrongAnswerFeedback(
                      chosenText,
                      correctText,
                      q.diagnosticNote
                    );
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl bg-white/80 border border-red-200/80 p-4 space-y-2 text-xs sm:text-sm"
                      >
                        <div className="font-bold text-[#132219]">
                          <span className="font-mono text-[#DC2626] mr-1.5">
                            ০{toBengaliDigits(idx + 1)}.
                          </span>
                          {q.prompt}
                        </div>
                        <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[#991B1B] space-y-1">
                          <div>
                            <strong>আপনার উত্তর (ভুল):</strong> {chosenText}
                          </div>
                          <div>
                            <strong>কেন ভুল:</strong> {fb.whyWrong}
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

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#132219]">
              এই মডিউলের শিখন-দিকনির্দেশনা (Diagnostic Notes)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {questions.map((q, idx) => (
                <div key={q.id} className="glass-card-3d rounded-xl p-4 space-y-1.5">
                  <div className="text-xs font-mono font-semibold text-[#15803D]">
                    দিকনির্দেশনা ০{toBengaliDigits(idx + 1)}
                  </div>
                  <p className="text-xs text-[#2C3E33] leading-relaxed">
                    {q.diagnosticNote}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {questions.map((q, qIdx) => {
            const selected = answers[q.id];
            return (
              <fieldset
                key={q.id}
                className="glass-card-3d rounded-2xl p-5 space-y-3"
              >
                <legend className="text-sm sm:text-base font-bold text-[#132219] leading-snug mb-2">
                  <span className="font-mono text-[#15803D] mr-2">
                    {qIdx < 9 ? '০' : ''}{toBengaliDigits(qIdx + 1)}.
                  </span>
                  {q.prompt}
                </legend>
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const isChecked = selected === optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-3 p-3 rounded-xl transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-[#ECF2ED]/95 border border-[#15803D] text-[#132219] font-semibold'
                            : 'glass-well text-[#2C3E33] hover:bg-white/75'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={isChecked}
                          onChange={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className="w-4 h-4 accent-[#15803D] shrink-0"
                        />
                        <span className="text-sm">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <span className="text-xs font-mono tabular-nums text-[#3F5247]">
              উত্তর সম্পন্ন: {toBengaliDigits(answeredCount)}/{toBengaliDigits(questions.length)}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onNextStep}
                className="px-4 py-2.5 text-xs font-semibold text-[#3F5247] btn-3d-glass rounded-xl cursor-pointer"
              >
                সরাসরি ভিডিও লেসনে যান
              </button>
              <button
                type="submit"
                disabled={answeredCount < questions.length}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer"
              >
                <span>Pre-Assessment জমা দিন</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

interface InteractiveLearningStepProps {
  course: Course;
  savedInteractive?: InteractiveLearningResult;
  onUpdateInteractive: (result: InteractiveLearningResult) => void;
  onNextStep: () => void;
}

export const InteractiveLearningStepView: React.FC<InteractiveLearningStepProps> = ({
  course,
  savedInteractive,
  onUpdateInteractive,
  onNextStep
}) => {
  return (
    <InteractiveLearningLab
      course={course}
      savedInteractive={savedInteractive}
      onUpdateInteractive={onUpdateInteractive}
      onNextStep={onNextStep}
    />
  );
};

interface PracticalAssignmentStepProps {
  course: Course;
  teacherName: string;
  savedSubmission?: PracticalAssignmentSubmission;
  cloudSubmission?: AssignmentSubmissionRecord;
  onSubmitAssignment: (submission: PracticalAssignmentSubmission) => void;
  onNextStep: () => void;
}

export const PracticalAssignmentStepView: React.FC<PracticalAssignmentStepProps> = ({
  course,
  teacherName,
  savedSubmission,
  cloudSubmission,
  onSubmitAssignment,
  onNextStep
}) => {
  const [artifactType, setArtifactType] = useState<AssignmentArtifactType>(
    savedSubmission?.artifactType ?? 'lesson-plan'
  );
  const [title, setTitle] = useState(savedSubmission?.title ?? '');
  const [gradeAndDuration, setGradeAndDuration] = useState(
    savedSubmission?.gradeAndDuration ?? ''
  );
  const [learningObjective, setLearningObjective] = useState(
    savedSubmission?.learningObjective ?? ''
  );
  const [activitiesAndMaterials, setActivitiesAndMaterials] = useState(
    savedSubmission?.activitiesAndMaterials ?? ''
  );
  const [assessmentMethod, setAssessmentMethod] = useState(
    savedSubmission?.assessmentMethod ?? ''
  );
  const [attachmentName, setAttachmentName] = useState(
    savedSubmission?.attachmentName ?? ''
  );
  const [justSubmitted, setJustSubmitted] = useState(false);

  useEffect(() => {
    if (savedSubmission) {
      setArtifactType(savedSubmission.artifactType);
      setTitle(savedSubmission.title);
      setGradeAndDuration(savedSubmission.gradeAndDuration);
      setLearningObjective(savedSubmission.learningObjective);
      setActivitiesAndMaterials(savedSubmission.activitiesAndMaterials);
      setAssessmentMethod(savedSubmission.assessmentMethod);
      setAttachmentName(savedSubmission.attachmentName ?? '');
    } else {
      const tpl = buildAssignmentTemplate(course, 'lesson-plan');
      setArtifactType('lesson-plan');
      setTitle(tpl.title);
      setGradeAndDuration(tpl.gradeAndDuration);
      setLearningObjective(tpl.learningObjective);
      setActivitiesAndMaterials(tpl.activitiesAndMaterials);
      setAssessmentMethod(tpl.assessmentMethod);
      setAttachmentName('');
    }
    setJustSubmitted(false);
  }, [course, savedSubmission]);

  const handleLoadTemplate = (nextType: AssignmentArtifactType) => {
    setArtifactType(nextType);
    const tpl = buildAssignmentTemplate(course, nextType);
    setTitle(tpl.title);
    setGradeAndDuration(tpl.gradeAndDuration);
    setLearningObjective(tpl.learningObjective);
    setActivitiesAndMaterials(tpl.activitiesAndMaterials);
    setAssessmentMethod(tpl.assessmentMethod);
    setJustSubmitted(false);
  };

  const canSubmit =
    title.trim().length > 2 &&
    learningObjective.trim().length > 4 &&
    activitiesAndMaterials.trim().length > 4;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const submission: PracticalAssignmentSubmission = {
      courseId: course.id,
      artifactType,
      title: title.trim(),
      gradeAndDuration: gradeAndDuration.trim() || '৬ষ্ঠ – ১০ম শ্রেণি · ৪৫ মিনিট',
      learningObjective: learningObjective.trim(),
      activitiesAndMaterials: activitiesAndMaterials.trim(),
      assessmentMethod:
        assessmentMethod.trim() || 'গঠনমূলক মূল্যায়ন ও এক্সিট টিকিট',
      attachmentName: attachmentName.trim() || undefined,
      submittedAt: new Date().toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    };
    onSubmitAssignment(submission);
    setJustSubmitted(true);
  };

  return (
    <div className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/75">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#15803D]">
            ধাপ ০৪ · Practical Assignment (Lesson Plan, Worksheet, Digital Content তৈরি)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#132219]">
            বাস্তব শ্রেণিকক্ষ উপকরণ নির্মাণ ও জমা দিন
          </h2>
          <p className="text-sm text-[#3F5247]">
            আপনার বিদ্যালয়ের শ্রেণিকক্ষের জন্য একটি Lesson Plan, Worksheet অথবা Digital Content নকশা তৈরি ও সংরক্ষণ করুন।
          </p>
        </div>

        {savedSubmission && (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DCFCE7]/80 text-xs font-semibold text-[#15803D] shrink-0">
            <FileCheck2 className="w-4 h-4" />
            <span>জমা সম্পন্ন · {savedSubmission.submittedAt}</span>
          </span>
        )}
      </div>

      {/* Artifact Type Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 glass-well rounded-xl">
          {(
            [
              { id: 'lesson-plan', label: 'Lesson Plan (পাঠ পরিকল্পনা)' },
              { id: 'worksheet', label: 'Worksheet (ওয়ার্কশিট)' },
              { id: 'digital-content', label: 'Digital Content (ডিজিটাল কনটেন্ট)' }
            ] as { id: AssignmentArtifactType; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleLoadTemplate(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                artifactType === tab.id
                  ? 'bg-white/95 text-[#132219] shadow-sm font-semibold border border-white'
                  : 'text-[#3F5247] hover:text-[#132219] hover:bg-white/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleLoadTemplate(artifactType)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#15803D] btn-3d-glass rounded-xl cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>মডিউল স্মার্ট টেমপ্লেট রিফ্রেশ</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#132219]">
              অ্যাসাইনমেন্ট শিরোনাম
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
              required
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#132219]">
              শ্রেণি ও সময়কাল
            </span>
            <input
              type="text"
              value={gradeAndDuration}
              onChange={(e) => setGradeAndDuration(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </label>
        </div>

        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-[#132219]">
            প্রত্যাশিত শিখনফল (Learning Objective)
          </span>
          <textarea
            rows={2}
            value={learningObjective}
            onChange={(e) => setLearningObjective(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            required
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-[#132219]">
            মূল কার্যক্রম, ধাপ ও ডিজিটাল/শ্রেণিকক্ষ উপকরণ
          </span>
          <textarea
            rows={5}
            value={activitiesAndMaterials}
            onChange={(e) => setActivitiesAndMaterials(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            required
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#132219]">
              মূল্যায়ন কৌশল (Assessment Strategy)
            </span>
            <input
              type="text"
              value={assessmentMethod}
              onChange={(e) => setAssessmentMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#132219]">
              ঐচ্ছিক ফাইল সংযুক্তি (স্লাইড/ডকুমেন্ট রেফারেন্স)
            </span>
            <div className="flex items-center gap-2">
              <label className="flex-1 inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium glass-input rounded-xl text-[#3F5247] cursor-pointer hover:bg-white/75">
                <Upload className="w-4 h-4 text-[#15803D] shrink-0" />
                <span className="truncate">
                  {attachmentName || 'নথি নির্বাচন করুন (ঐচ্ছিক)'}
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setAttachmentName(file.name);
                  }}
                />
              </label>
            </div>
          </label>
        </div>

        {(justSubmitted || savedSubmission) && (
          <div className="p-3.5 rounded-xl bg-[#DCFCE7]/70 border border-[#15803D]/30 text-xs font-medium text-[#14532D]">
            আপনার Practical Assignment সফলভাবে সংরক্ষিত হয়েছে! চাইলে এটি ডাউনলোড করে পোর্টফোলিওতে রাখতে পারেন এবং ধাপ ০৫-এ গিয়ে চূড়ান্ত মূল্যায়ন ও সনদ সম্পন্ন করতে পারেন।
          </div>
        )}

        {cloudSubmission && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-1.5 ${
              cloudSubmission.status === 'approved'
                ? 'bg-[#ECF2ED]/90 border-[#15803D]/35 text-[#14532D]'
                : cloudSubmission.status === 'needs_revision'
                ? 'bg-[#FEF2F2]/90 border-[#FECACA] text-[#B91C1C]'
                : 'bg-amber-50/90 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                মেন্টর মূল্যায়ন:{' '}
                {cloudSubmission.status === 'approved'
                  ? 'অনুমোদিত'
                  : cloudSubmission.status === 'needs_revision'
                  ? 'সংশোধন প্রয়োজন'
                  : 'মূল্যায়নের অপেক্ষায়'}
              </span>
              {cloudSubmission.status !== 'submitted' && (
                <span className="font-mono tabular-nums">
                  স্কোর: {toBengaliDigits(cloudSubmission.mentorScore)}/১০০
                </span>
              )}
            </div>
            {cloudSubmission.mentorFeedback && (
              <p className="leading-relaxed">
                <strong>মন্তব্য:</strong> {cloudSubmission.mentorFeedback}
              </p>
            )}
            {cloudSubmission.reviewedByName && (
              <div className="text-[11px] opacity-85">
                পর্যালোচক: {cloudSubmission.reviewedByName}
                {cloudSubmission.reviewedAt ? ` · ${cloudSubmission.reviewedAt}` : ''}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() =>
              downloadPracticalAssignmentTxt(course.title, teacherName, {
                courseId: course.id,
                artifactType,
                title: title.trim() || course.title,
                gradeAndDuration,
                learningObjective,
                activitiesAndMaterials,
                assessmentMethod,
                attachmentName,
                submittedAt:
                  savedSubmission?.submittedAt ??
                  new Date().toLocaleDateString('bn-BD')
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>নথি ডাউনলোড (.txt)</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald disabled:opacity-50 rounded-xl cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>
                {savedSubmission ? 'অ্যাসাইনমেন্ট আপডেট করুন' : 'অ্যাসাইনমেন্ট জমা দিন'}
              </span>
            </button>

            <button
              type="button"
              onClick={onNextStep}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#132219] btn-3d-glass rounded-xl cursor-pointer"
            >
              <span>ধাপ ০৫: Post-Assessment & Cert</span>
              <ArrowRight className="w-4 h-4 text-[#15803D]" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

interface CertificationStepProps {
  course: Course;
  status: CoursePathwayStatus;
  pathwayProgress: CertificationPathwayProgress;
  quizResult?: QuizResult;
  achievements: EvaluatedAchievement[];
  onSelectStep: (step: PathwayStepId) => void;
  onGoToQuiz: () => void;
  onGoToCertificate: () => void;
}

export const CertificationStepView: React.FC<CertificationStepProps> = ({
  course,
  status,
  pathwayProgress,
  quizResult,
  achievements,
  onSelectStep,
  onGoToQuiz,
  onGoToCertificate
}) => {
  const preRes = pathwayProgress.preAssessments[course.id];
  const unlockedBadges = achievements.filter((a) => a.status.unlocked);
  const growthDelta =
    preRes && quizResult ? quizResult.percentage - preRes.percentage : null;

  return (
    <div className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/75">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#15803D]">
            ধাপ ০৫ · Post-Assessment & Certification (চূড়ান্ত মূল্যায়ন, স্কোর, ব্যাজ ও সার্টিফিকেট)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#132219]">
            সার্টিফিকেশন অর্জন ও প্রাক-উত্তর দক্ষতা তুলনা
          </h2>
          <p className="text-sm text-[#3F5247]">
            সবগুলো ধাপের অগ্রগতি যাচাই করে চূড়ান্ত Post-Assessment কুইজে ৬০% নম্বর অর্জন করলে আপনার ডিজিটাল ব্যাজ ও CPD সার্টিফিকেট আনলক হবে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onGoToQuiz}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>
              {quizResult
                ? `পুনরায় Post-Assessment দিন (${toBengaliDigits(quizResult.percentage)}%)`
                : 'চূড়ান্ত Post-Assessment শুরু করুন'}
            </span>
          </button>

          {quizResult?.passed && (
            <button
              type="button"
              onClick={onGoToCertificate}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#132219] btn-3d-glass ring-1 ring-[#15803D]/40 rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#15803D]" />
              <span>CPD সার্টিফিকেট ডাউনলোড</span>
            </button>
          )}
        </div>
      </div>

      {/* Pre vs Post Score & Certificate Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card-3d rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-[#3F5247]">ধাপ ০১ · Pre-Assessment স্কোর</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
            {preRes
              ? `${toBengaliDigits(preRes.percentage)}%`
              : 'সম্পন্ন হয়নি'}
          </div>
          <div className="text-xs text-[#3F5247]">
            {preRes
              ? `${toBengaliDigits(preRes.score)}/${toBengaliDigits(preRes.total)} সঠিক উত্তর`
              : 'প্রশিক্ষণ পূর্ব বেসলাইন যাচাই করুন'}
          </div>
        </div>

        <div className="glass-card-3d rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-[#3F5247]">ধাপ ০৫ · Post-Assessment স্কোর</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D]">
            {quizResult
              ? `${toBengaliDigits(quizResult.percentage)}%`
              : 'অপেক্ষমাণ'}
          </div>
          <div className="text-xs text-[#3F5247]">
            {quizResult
              ? `${toBengaliDigits(quizResult.score)}/${toBengaliDigits(quizResult.total)} সঠিক · ${
                  quizResult.passed ? 'উত্তীর্ণ' : '৬০% প্রয়োজন'
                }`
              : '১০ প্রশ্নের র্যান্ডম চূড়ান্ত মূল্যায়ন কুইজ'}
          </div>
        </div>

        <div className="glass-card-3d rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-[#3F5247]">দক্ষতা উন্নতি ও সনদ স্থিতি</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
            {growthDelta !== null
              ? `${growthDelta >= 0 ? '+' : ''}${toBengaliDigits(growthDelta)}% উন্নতি`
              : quizResult?.passed
                ? 'সনদ আনলক'
                : `${toBengaliDigits(status.completedSteps)}/৫ ধাপ`}
          </div>
          <div className="text-xs font-medium text-[#15803D] inline-flex items-center gap-1">
            {quizResult?.passed ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>সনদ আইডি: {quizResult.certificateId}</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-[#3F5247]" />
                <span className="text-[#3F5247]">
                  ৬০% পেলেই সনদ আনলক হবে
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 5-Step Readiness Checklist */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-[#132219]">
          ‘{course.title}’ — ৫-ধাপ সার্টিফিকেশন চেকলিস্ট
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PATHWAY_STEPS.map((s) => {
            const done = status.stepStatus[s.id];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  s.id === 'certification' ? onGoToQuiz() : onSelectStep(s.id)
                }
                className={`text-left p-3.5 rounded-xl transition-all cursor-pointer space-y-1.5 ${
                  done
                    ? 'bg-[#DCFCE7]/65 border border-[#15803D]/35'
                    : 'glass-well hover:bg-white/75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-[#15803D]">
                    ধাপ {s.numBn}
                  </span>
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                  ) : (
                    <span className="text-[11px] text-[#3F5247]">বাকি</span>
                  )}
                </div>
                <div className="text-xs font-bold text-[#132219]">
                  {s.shortTitle}
                </div>
                <div className="text-[11px] text-[#3F5247]">{s.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unlocked Badges Strip */}
      <div className="pt-4 border-t border-white/75 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#132219]">
            <Trophy className="w-4 h-4 text-[#B45309]" />
            <span>
              অর্জিত ডিজিটাল ব্যাজ ({toBengaliDigits(unlockedBadges.length)}/
              {toBengaliDigits(achievements.length)})
            </span>
          </div>
          {quizResult?.passed && (
            <button
              type="button"
              onClick={onGoToCertificate}
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
            >
              সার্টিফিকেট স্টুডিওতে যান →
            </button>
          )}
        </div>

        {unlockedBadges.length === 0 ? (
          <p className="text-xs text-[#3F5247]">
            ভিডিও লেসন ও চূড়ান্ত মূল্যায়ন কুইজ সম্পন্ন করলেই আপনার ডিজিটাল দক্ষতা ব্যাজ আনলক হতে শুরু করবে।
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {unlockedBadges.slice(0, 4).map((b) => (
              <div
                key={b.id}
                className="glass-well rounded-xl px-3.5 py-2.5 flex items-center gap-2.5"
              >
                <AchievementBadgeEmblem
                  iconKey={b.iconKey}
                  tier={b.tier}
                  unlocked={true}
                  size="sm"
                />
                <div>
                  <div className="text-xs font-bold text-[#132219]">
                    {b.titleEn}
                  </div>
                  <div className="text-[11px] text-[#3F5247]">{b.titleBn}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
