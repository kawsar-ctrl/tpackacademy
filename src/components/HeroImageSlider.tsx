import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { Course } from '../types/lms';
import { EcoImage } from './EcoImage';
import { toBengaliDigits } from '../utils/lmsHelpers';
import heroTeachersImg from '../assets/images/hero_bangladeshi_teachers_1794726526019.jpg';

interface HeroImageSliderProps {
  courses: Course[];
  onSelectCourse?: (courseId: string) => void;
}

interface HeroSlide {
  id: string;
  courseId?: string;
  src: string;
  alt: string;
  academyLabel: string;
  title: string;
  caption: string;
}

type TransitionPreset =
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'zoom-fade'
  | 'blur-dissolve'
  | 'flip-tilt'
  | 'diagonal-glide';

const TRANSITION_PRESETS: TransitionPreset[] = [
  'slide-left',
  'slide-right',
  'slide-up',
  'zoom-fade',
  'blur-dissolve',
  'flip-tilt',
  'diagonal-glide'
];

function pickRandomTransition(previous: TransitionPreset): TransitionPreset {
  const pool = TRANSITION_PRESETS.filter((preset) => preset !== previous);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'zoom-fade';
}

function getTransitionVariants(
  preset: TransitionPreset,
  reducedMotion: boolean
) {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 }
    };
  }

  switch (preset) {
    case 'slide-left':
      return {
        initial: { opacity: 0, x: '12%', scale: 1.03 },
        animate: { opacity: 1, x: '0%', scale: 1 },
        exit: { opacity: 0, x: '-10%', scale: 0.99 }
      };
    case 'slide-right':
      return {
        initial: { opacity: 0, x: '-12%', scale: 1.03 },
        animate: { opacity: 1, x: '0%', scale: 1 },
        exit: { opacity: 0, x: '10%', scale: 0.99 }
      };
    case 'slide-up':
      return {
        initial: { opacity: 0, y: '10%', scale: 1.02 },
        animate: { opacity: 1, y: '0%', scale: 1 },
        exit: { opacity: 0, y: '-8%', scale: 0.99 }
      };
    case 'zoom-fade':
      return {
        initial: { opacity: 0, scale: 1.12 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.95 }
      };
    case 'blur-dissolve':
      return {
        initial: { opacity: 0, filter: 'blur(10px)', scale: 1.05 },
        animate: { opacity: 1, filter: 'blur(0px)', scale: 1 },
        exit: { opacity: 0, filter: 'blur(8px)', scale: 1.02 }
      };
    case 'flip-tilt':
      return {
        initial: { opacity: 0, rotateY: 16, scale: 0.96 },
        animate: { opacity: 1, rotateY: 0, scale: 1 },
        exit: { opacity: 0, rotateY: -14, scale: 0.97 }
      };
    case 'diagonal-glide':
      return {
        initial: { opacity: 0, x: '8%', y: '6%', scale: 1.08 },
        animate: { opacity: 1, x: '0%', y: '0%', scale: 1 },
        exit: { opacity: 0, x: '-6%', y: '-4%', scale: 0.98 }
      };
  }
}

export const HeroImageSlider: React.FC<HeroImageSliderProps> = ({
  courses,
  onSelectCourse
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [transitionPreset, setTransitionPreset] =
    useState<TransitionPreset>('zoom-fade');
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isHoverPaused, setIsHoverPaused] = useState(false);

  const slides = useMemo<HeroSlide[]>(() => {
    const moduleSlides: HeroSlide[] = courses.map((course, idx) => ({
      id: `module-slide-${course.id}`,
      courseId: course.id,
      src: course.imagePath || heroTeachersImg,
      alt: `${course.title} — ${course.categoryLabel}`,
      academyLabel: `${course.categoryLabel} · মডিউল ${toBengaliDigits(
        String(idx + 1).padStart(2, '0')
      )}`,
      title: course.title,
      caption: course.subtitle
    }));

    if (moduleSlides.length > 0) {
      return moduleSlides;
    }

    return [
      {
        id: 'fallback-hero-studio',
        src: heroTeachersImg,
        alt: 'TPACK Academy শিক্ষক প্রশিক্ষণ ও সহযোগিতামূলক শিক্ষণ স্টুডিও',
        academyLabel: 'TPACK Academy',
        title: 'শিক্ষক প্রশিক্ষণ প্ল্যাটফর্ম',
        caption: 'আধুনিক শ্রেণিকক্ষে বিষয়জ্ঞান, শিক্ষণকৌশল ও প্রযুক্তির সমন্বয়'
      }
    ];
  }, [courses]);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (slides.length <= 1) return;
      setTransitionPreset((prev) => pickRandomTransition(prev));
      setActiveIndex(
        ((nextIdx % slides.length) + slides.length) % slides.length
      );
    },
    [slides.length]
  );

  const handleNext = useCallback(() => {
    goToSlide(safeIndex + 1);
  }, [safeIndex, goToSlide]);

  const handlePrev = useCallback(() => {
    goToSlide(safeIndex - 1);
  }, [safeIndex, goToSlide]);

  useEffect(() => {
    if (!isAutoPlaying || isHoverPaused || slides.length <= 1) return;
    const timerId = window.setInterval(() => {
      setTransitionPreset((prev) => pickRandomTransition(prev));
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 3600);
    return () => window.clearInterval(timerId);
  }, [isAutoPlaying, isHoverPaused, slides.length]);

  const activeSlide = slides[safeIndex];
  const variants = getTransitionVariants(transitionPreset, prefersReducedMotion);
  const progressRatio = ((safeIndex + 1) / Math.max(1, slides.length)) * 100;

  return (
    <div
      className="relative w-full h-full min-h-[280px] sm:min-h-[340px] rounded-xl overflow-hidden border border-white/80 shadow-inner bg-[#0F261A] [perspective:1100px]"
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
      onFocusCapture={() => setIsHoverPaused(true)}
      onBlurCapture={() => setIsHoverPaused(false)}
      aria-roledescription="carousel"
      aria-label="সকল প্রশিক্ষণ মডিউলের কাভার স্লাইডার"
    >
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={activeSlide.id}
          initial={variants.initial}
          animate={variants.animate}
          exit={variants.exit}
          transition={{
            duration: prefersReducedMotion ? 0.15 : 0.7,
            ease: [0.16, 1, 0.3, 1]
          }}
          className="absolute inset-0 w-full h-full will-change-transform"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 1 }}
            animate={prefersReducedMotion ? false : { scale: 1.045 }}
            transition={{ duration: 3.6, ease: 'linear' }}
            className="w-full h-full"
          >
            <EcoImage
              src={activeSlide.src}
              alt={activeSlide.alt}
              fallbackLabel={activeSlide.title}
              className="w-full h-full object-cover block"
            />
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {/* Measured contrast scrim for legible foreground caption & controls */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/28 to-black/10 pointer-events-none"
      />

      {/* Top-right Prev / Play-Pause / Next controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="পূর্ববর্তী মডিউল স্লাইড"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/45 hover:bg-black/68 backdrop-blur-md border border-white/25 text-white transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setIsAutoPlaying((prev) => !prev)}
          aria-label={isAutoPlaying ? 'স্লাইডার বিরতি দিন' : 'স্লাইডার চালু করুন'}
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/45 hover:bg-black/68 backdrop-blur-md border border-white/25 text-white transition-colors cursor-pointer"
        >
          {isAutoPlaying ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5" />
          )}
        </button>
        <button
          type="button"
          onClick={handleNext}
          aria-label="পরবর্তী মডিউল স্লাইড"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/45 hover:bg-black/68 backdrop-blur-md border border-white/25 text-white transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom caption + module link + slide progress bar */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-md min-w-0">
            <div className="text-[11px] font-semibold text-[#86EFAC] tracking-wide truncate">
              {activeSlide.academyLabel}
            </div>
            <h2 className="text-sm sm:text-base font-bold text-white leading-snug line-clamp-1">
              {activeSlide.title}
            </h2>
            <p className="text-xs text-white/85 leading-snug line-clamp-1">
              {activeSlide.caption}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeSlide.courseId && onSelectCourse && (
              <button
                type="button"
                onClick={() => onSelectCourse(activeSlide.courseId!)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span>মডিউলে যান</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="text-xs font-mono tabular-nums font-semibold text-white/95">
              {toBengaliDigits(String(safeIndex + 1).padStart(2, '0'))}/
              {toBengaliDigits(String(slides.length).padStart(2, '0'))}
            </span>
          </div>
        </div>

        {/* Continuous progress track for all modules */}
        <div
          className="w-full h-1 rounded-sm bg-white/20 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[#4ADE80] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${progressRatio / 100})` }}
          />
        </div>
      </div>
    </div>
  );
};
