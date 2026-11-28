import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Cpu,
  GraduationCap,
  HeartHandshake,
  Sparkles
} from 'lucide-react';
import { ACADEMIES } from '../data/academiesData';
import { AcademyId, Course, CourseCategory, QuizResult } from '../types/lms';
import { toBengaliDigits } from '../utils/lmsHelpers';

interface AcademyShowcaseSectionProps {
  courses: Course[];
  selectedCategory: CourseCategory;
  completedLessonIds: string[];
  quizResults: Record<string, QuizResult>;
  onSelectAcademy: (academy: CourseCategory) => void;
  onOpenCourse: (courseId: string) => void;
}

const ACADEMY_ICONS: Record<AcademyId, React.ReactNode> = {
  'teaching-excellence': <BookOpen className="w-5 h-5 text-[#15803D]" />,
  'digital-ai-educator': <Cpu className="w-5 h-5 text-[#15803D]" />,
  'child-development-wellbeing': (
    <HeartHandshake className="w-5 h-5 text-[#15803D]" />
  ),
  'professional-growth': <Sparkles className="w-5 h-5 text-[#15803D]" />,
  'educational-leadership': <Compass className="w-5 h-5 text-[#15803D]" />
};

function parseCpdHours(label: string): number {
  const digitsMap: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9'
  };
  const ascii = label.replace(/[০-৯]/g, (d) => digitsMap[d] ?? d);
  const match = ascii.match(/\d+/);
  return match ? Number(match[0]) : 8;
}

export const AcademyShowcaseSection: React.FC<AcademyShowcaseSectionProps> = ({
  courses,
  selectedCategory,
  completedLessonIds,
  quizResults,
  onSelectAcademy,
  onOpenCourse
}) => {
  const academyStats = useMemo(() => {
    return ACADEMIES.map((academy) => {
      const academyCourses = courses.filter((c) => c.category === academy.id);
      const totalLessons = academyCourses.reduce(
        (sum, c) => sum + c.lessons.length,
        0
      );
      const completedLessons = academyCourses.reduce(
        (sum, c) =>
          sum +
          c.lessons.filter((l) => completedLessonIds.includes(l.id)).length,
        0
      );
      const passedQuizzes = academyCourses.filter(
        (c) => quizResults[c.id]?.passed
      ).length;
      const totalCpdHours = academyCourses.reduce(
        (sum, c) => sum + parseCpdHours(c.cpdHoursLabel),
        0
      );
      const pct =
        totalLessons > 0
          ? Math.round((completedLessons / totalLessons) * 100)
          : 0;

      return {
        ...academy,
        courses: academyCourses,
        totalLessons,
        completedLessons,
        passedQuizzes,
        totalCpdHours,
        pct
      };
    });
  }, [courses, completedLessonIds, quizResults]);

  const handleFilterAndScroll = (category: CourseCategory) => {
    onSelectAcademy(category);
    const el = document.getElementById('catalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="academies-overview"
      aria-label="TPACK Academy ৫টি বিশেষায়িত একাডেমি"
      className="space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/75">
        <div className="space-y-1.5 max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>TPACK Academy Architecture · ৫টি বিশেষায়িত একাডেমি</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#132219] tracking-tight">
            ৫টি একাডেমিতে বিন্যস্ত পূর্ণাঙ্গ শিক্ষক পেশাগত উন্নয়ন LMS
          </h2>
          <p className="text-sm text-[#3F5247] leading-relaxed">
            আপনার পেশাগত লক্ষ্য অনুযায়ী নির্ধারিত একাডেমি নির্বাচন করুন—শ্রেণিকক্ষ পেডাগজি থেকে শুরু করে এআই শিক্ষণ, শিশু মনোবিজ্ঞান, পেশাগত প্রবৃদ্ধি এবং বিদ্যালয় নেতৃত্ব পর্যন্ত সব প্রশিক্ষণ এখন সুসংগঠিত।
          </p>
        </div>

        {selectedCategory !== 'all' && (
          <button
            type="button"
            onClick={() => handleFilterAndScroll('all')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
          >
            <span>সব ৫টি একাডেমি দেখুন</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#15803D]" />
          </button>
        )}
      </div>

      {/* 5-Academy Bento Grid (3 top + 2 balanced bottom or 6-col responsive spans) */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
        {academyStats.map((academy, idx) => {
          const isSelected = selectedCategory === academy.id;
          const colSpanClass =
            idx < 3 ? 'md:col-span-2' : 'md:col-span-3';
          return (
            <article
              key={academy.id}
              className={`${colSpanClass} glass-card-3d rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all ${
                isSelected ? 'ring-2 ring-[#15803D] bg-white/90 shadow-md' : ''
              }`}
            >
              <div className="space-y-3">
                {/* Unboxed typographic header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#3F5247]">
                      <span className="font-mono font-bold text-[#15803D]">
                        {academy.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {toBengaliDigits(academy.courses.length)} মডিউল
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {toBengaliDigits(academy.totalCpdHours)} CPD ঘণ্টা
                      </span>
                    </div>
                    <h3 className="text-lg font-bold font-display text-[#132219] leading-snug">
                      {academy.titleEn}
                    </h3>
                    <div className="text-xs font-semibold text-[#15803D]">
                      {academy.titleBn}
                    </div>
                  </div>

                  <div className="glass-3d-icon-well w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
                    {ACADEMY_ICONS[academy.id]}
                  </div>
                </div>

                <div className="text-xs font-medium text-[#2C3E33] leading-relaxed">
                  {academy.focusEn}
                </div>

                <p className="text-xs text-[#3F5247] leading-relaxed">
                  {academy.descriptionBn}
                </p>

                {/* Preview of key courses in this Academy */}
                {academy.courses.length > 0 && (
                  <div className="pt-2 border-t border-[#132219]/8 space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#3F5247]">
                      প্রধান মডিউলসমূহ:
                    </div>
                    <ul className="space-y-1">
                      {academy.courses.slice(0, 3).map((course) => (
                        <li key={course.id}>
                          <button
                            type="button"
                            onClick={() => onOpenCourse(course.id)}
                            className="w-full text-left text-xs text-[#132219] hover:text-[#15803D] font-medium truncate transition-colors cursor-pointer"
                            title={course.title}
                          >
                            → {course.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-2 border-t border-white/75">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#3F5247]">
                    <span className="font-mono tabular-nums">
                      পাঠ: {toBengaliDigits(academy.completedLessons)}/
                      {toBengaliDigits(academy.totalLessons)} · কুইজ:{' '}
                      {toBengaliDigits(academy.passedQuizzes)}/
                      {toBengaliDigits(academy.courses.length)}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#132219]">
                      {toBengaliDigits(academy.pct)}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 glass-well rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#15803D] to-[#22C55E] transition-transform duration-300 origin-left"
                      style={{ transform: `scaleX(${academy.pct / 100})` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleFilterAndScroll(isSelected ? 'all' : academy.id)
                  }
                  aria-pressed={isSelected}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer min-h-[40px] ${
                    isSelected ? 'btn-3d-emerald' : 'btn-3d-glass text-[#132219]'
                  }`}
                >
                  <span>
                    {isSelected
                      ? 'সক্রিয় একাডেমি (সব দেখতে ক্লিক করুন)'
                      : `${academy.code} কোর্সসমূহ দেখুন`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
