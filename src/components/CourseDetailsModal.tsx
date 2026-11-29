import React, { useMemo } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crown,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  Sparkles,
  Target,
  Users,
  X
} from 'lucide-react';
import { Course, QuizResult } from '../types/lms';
import { getDetailedCourseSpec } from '../data/courseDetailsCatalog';
import { toBengaliDigits } from '../utils/lmsHelpers';
import { EcoImage } from './EcoImage';

interface CourseDetailsModalProps {
  course: Course | null;
  completedLessonIds: string[];
  quizResult?: QuizResult;
  isLocked?: boolean;
  onClose: () => void;
  onStartCourse: (courseId: string, lessonId?: string) => void;
  onOpenUpgradeModal?: () => void;
}

export const CourseDetailsModal: React.FC<CourseDetailsModalProps> = ({
  course,
  completedLessonIds,
  quizResult,
  isLocked = false,
  onClose,
  onStartCourse,
  onOpenUpgradeModal
}) => {
  const spec = useMemo(() => (course ? getDetailedCourseSpec(course) : null), [course]);

  if (!course || !spec) return null;

  const completedCount = course.lessons.filter((l) =>
    completedLessonIds.includes(l.id)
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0F1E15]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${course.title} — বিস্তারিত সিলেবাস`}
      onClick={onClose}
    >
      <div
        className="glass-surface rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col bg-[#F5F9F6]/95 border border-white/90 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-[#132219]/10 flex items-start justify-between gap-4 bg-white/60">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F5247]">
              <span className="font-semibold text-[#15803D]">
                {course.categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{course.totalDurationLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{course.levelLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {toBengaliDigits(completedCount)}/{toBengaliDigits(course.lessons.length)} পাঠ সম্পন্ন
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#132219] tracking-tight">
              {course.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#3F5247]">
              {course.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-10 h-10 rounded-xl btn-3d-glass flex items-center justify-center text-[#3F5247] hover:text-[#132219] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-6 space-y-7">
          {/* Course Summary + Thumbnail + Instructor Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-white/80 bg-[#E8EFEA] min-h-[210px]">
              <EcoImage
                src={course.imagePath}
                alt={course.title}
                fallbackLabel={course.title}
                className="w-full h-full object-cover block"
              />
            </div>

            <div className="lg:col-span-7 glass-card-3d rounded-2xl p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#15803D]">
                  কোর্সের পূর্ণাঙ্গ পরিচিতি ও কাঠামো
                </div>
                <p className="text-sm text-[#2C3E33] leading-relaxed">
                  {course.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#132219]/8 text-xs">
                <div>
                  <div className="text-[#3F5247] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>উপযোগী অংশগ্রহণকারী</span>
                  </div>
                  <div className="font-semibold text-[#132219] mt-0.5 leading-snug">
                    {spec.targetAudience}
                  </div>
                </div>
                <div>
                  <div className="text-[#3F5247] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>পূর্বপ্রস্তুতি (Prerequisites)</span>
                  </div>
                  <div className="font-semibold text-[#132219] mt-0.5 leading-snug">
                    {spec.prerequisites}
                  </div>
                </div>
                <div>
                  <div className="text-[#3F5247] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>শিক্ষণ পদ্ধতি</span>
                  </div>
                  <div className="font-semibold text-[#132219] mt-0.5 leading-snug">
                    {spec.studyMode}
                  </div>
                </div>
                <div>
                  <div className="text-[#3F5247] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>প্রশিক্ষক ও সনদ</span>
                  </div>
                  <div className="font-semibold text-[#132219] mt-0.5 leading-snug">
                    {course.instructor} ({course.cpdHoursLabel})
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Learning Outcomes & Core Frameworks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 glass-card-3d rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#132219]">
                <Target className="w-4 h-4 text-[#15803D]" />
                <span>এই কোর্স শেষে অর্জিতব্য মূল দক্ষতা (Learning Outcomes)</span>
              </div>
              <ul className="space-y-2.5">
                {spec.learningOutcomes.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-[#2C3E33] leading-relaxed"
                  >
                    <span className="font-mono tabular-nums text-xs font-bold text-[#15803D] mt-0.5 shrink-0">
                      ০{toBengaliDigits(idx + 1)}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 glass-card-3d rounded-2xl p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#132219]">
                  <Layers className="w-4 h-4 text-[#15803D]" />
                  <span>মূল তাত্ত্বিক ও ব্যবহারিক ফ্রেমওয়ার্ক</span>
                </div>
                <ul className="space-y-1.5">
                  {spec.coreFrameworks.map((fw, idx) => (
                    <li
                      key={idx}
                      className="text-xs font-medium text-[#132219] py-1.5 px-3 rounded-lg glass-well"
                    >
                      {fw}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#132219]/8">
                <div className="text-xs font-bold text-[#132219]">
                  কোর্স শেষে তৈরি বাস্তব উপকরণ (Deliverables)
                </div>
                <ul className="space-y-1.5">
                  {spec.practicalDeliverables.map((del, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-[#3F5247]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                      <span>{del}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Real Classroom Case Study */}
          <div className="glass-card-3d rounded-2xl p-5 space-y-3">
            <div className="text-xs font-semibold text-[#15803D]">
              বাস্তব শ্রেণিকক্ষ কেস স্টাডি · Real Classroom Impact
            </div>
            <h3 className="text-base font-bold text-[#132219]">
              {spec.classroomCaseStudy.title}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl glass-well space-y-1">
                <div className="font-semibold text-[#132219]">প্রেক্ষাপট ও চ্যালেঞ্জ</div>
                <p className="text-[#3F5247] leading-relaxed">
                  {spec.classroomCaseStudy.scenario}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#DCFCE7]/50 border border-[#15803D]/20 space-y-1">
                <div className="font-semibold text-[#15803D]">সমাধান ও প্রমাণিত ফলাফল</div>
                <p className="text-[#132219] leading-relaxed">
                  {spec.classroomCaseStudy.solutionImpact}
                </p>
              </div>
            </div>
          </div>

          {/* Detailed Lesson-by-Lesson Explainer Syllabus */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-bold text-[#132219]">
                <PlayCircle className="w-4 h-4 text-[#15803D]" />
                <span>
                  মডিউলভিত্তিক পূর্ণাঙ্গ সিলেবাস ও এক্সপ্লেইনার ভিডিও ({toBengaliDigits(course.lessons.length)}টি পাঠ)
                </span>
              </div>
              <span className="text-xs text-[#3F5247]">
                প্রতিটি পাঠে ৪-দৃশ্যের অ্যানিমেটেড এক্সপ্লেইনার ভিডিও ও লেসন প্ল্যান রয়েছে
              </span>
            </div>

            <div className="space-y-3">
              {course.lessons.map((lesson) => {
                const done = completedLessonIds.includes(lesson.id);
                return (
                  <div
                    key={lesson.id}
                    className="glass-card-3d rounded-2xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F5247]">
                          <span className="font-semibold text-[#15803D]">
                            {lesson.number}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {lesson.durationLabel} এক্সপ্লেইনার ভিডিও
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{lesson.material.formatLabel}</span>
                          {done && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#15803D]">সম্পন্ন</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-base font-bold text-[#132219]">
                          {lesson.title}
                        </h4>
                      </div>

                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartCourse(course.id, lesson.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-3d-glass text-[#132219] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5 text-[#15803D]" />
                          <span>এই পাঠ চালু করুন</span>
                        </button>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[#3F5247] leading-relaxed">
                      {lesson.material.summary}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl glass-well space-y-1">
                        <div className="font-semibold text-[#132219]">
                          ভিডিও অধ্যায় ও ব্যাখ্যা:
                        </div>
                        <ul className="space-y-1 text-[#3F5247]">
                          {lesson.chapters.map((ch, cIdx) => (
                            <li key={cIdx}>
                              • {ch.title}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-3 rounded-xl glass-well space-y-1">
                        <div className="font-semibold text-[#132219]">
                          শ্রেণিকক্ষ কার্যক্রম ({lesson.material.classroomActivity.gradeLevel}):
                        </div>
                        <p className="text-[#3F5247] leading-relaxed">
                          {lesson.material.classroomActivity.objective}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Assessment Weights & References */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 glass-card-3d rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#132219]">
                <ClipboardCheck className="w-4 h-4 text-[#15803D]" />
                <span>৫-ধাপের মূল্যায়ন ও CPD সার্টিফিকেশন নম্বর বণ্টন</span>
              </div>
              <div className="divide-y divide-[#132219]/8">
                {spec.assessmentBreakdown.map((row, idx) => (
                  <div
                    key={idx}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#132219]">
                        {row.component}
                      </div>
                      <div className="text-[#3F5247]">{row.criteria}</div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-[#15803D] shrink-0">
                      {row.weight}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 glass-card-3d rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#132219]">
                <BookOpen className="w-4 h-4 text-[#15803D]" />
                <span>রেফারেন্স রিসার্চ ও স্টাডি রিসোর্স</span>
              </div>
              <ul className="space-y-2">
                {spec.referenceResources.map((ref, idx) => (
                  <li
                    key={idx}
                    className="p-3 rounded-xl glass-well flex items-start justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-[#132219]">{ref.title}</span>
                    <span className="text-[#15803D] font-semibold shrink-0">
                      {ref.kind}
                    </span>
                  </li>
                ))}
              </ul>
              {quizResult && (
                <div className="p-3 rounded-xl bg-[#DCFCE7]/50 border border-[#15803D]/25 text-xs text-[#132219] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span>
                    আপনার সেরা Post-Assessment স্কোর:{' '}
                    <strong className="font-mono tabular-nums">
                      {toBengaliDigits(quizResult.percentage)}%
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-6 py-4 border-t border-[#132219]/10 bg-white/75 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            বন্ধ করুন
          </button>

          {isLocked && onOpenUpgradeModal ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUpgradeModal();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>প্রো সদস্যপদ দিয়ে আনলক করুন</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartCourse(course.id);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLocked ? <Lock className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
              <span>এক্সপ্লেইনার ভিডিও ও প্রশিক্ষণ শুরু করুন</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
