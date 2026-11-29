import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Award, CheckCircle2, ChevronRight, Sparkles, Trophy, X } from 'lucide-react';
import { EvaluatedAchievement } from '../types/lms';
import { toBengaliDigits } from '../utils/lmsHelpers';
import { AchievementBadgeEmblem } from './AchievementBadgeEmblem';

interface QuizCelebrationOverlayProps {
  isOpen: boolean;
  courseTitle: string;
  score: number;
  total: number;
  percentage: number;
  achievements: EvaluatedAchievement[];
  onClose: () => void;
  onOpenCertificate: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  tiltPhase: number;
  tiltSpeed: number;
  shape: 'rect' | 'diamond' | 'circle';
  alpha: number;
}

const CONFETTI_COLORS = [
  '#15803D',
  '#22C55E',
  '#4ADE80',
  '#F59E0B',
  '#FBBF24',
  '#0EA5E9',
  '#FFFFFF'
];

function playCelebrationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.04, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Web Audio optional
  }
}

export const QuizCelebrationOverlay: React.FC<QuizCelebrationOverlayProps> = ({
  isOpen,
  courseTitle,
  score,
  total,
  percentage,
  achievements,
  onClose,
  onOpenCertificate
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Confetti physics burst + subtle celebratory sound
  useEffect(() => {
    if (!isOpen) return;

    if (!prefersReducedMotion) {
      playCelebrationChime();
    }

    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const shapes: ConfettiParticle['shape'][] = ['rect', 'diamond', 'circle'];
    const particles: ConfettiParticle[] = [];

    // Left & right celebratory side cannons + top shower
    for (let i = 0; i < 120; i += 1) {
      const mode = i % 3;
      let x = width * Math.random();
      let y = -20 - Math.random() * 140;
      let vx = (Math.random() - 0.5) * 4.5;
      let vy = 2.5 + Math.random() * 3.5;

      if (mode === 0) {
        // Left cannon burst
        x = width * 0.14 + Math.random() * 40;
        y = height * 0.58 + (Math.random() - 0.5) * 80;
        vx = 3.5 + Math.random() * 7.5;
        vy = -(7.5 + Math.random() * 7.5);
      } else if (mode === 1) {
        // Right cannon burst
        x = width * 0.86 - Math.random() * 40;
        y = height * 0.58 + (Math.random() - 0.5) * 80;
        vx = -(3.5 + Math.random() * 7.5);
        vy = -(7.5 + Math.random() * 7.5);
      }

      particles.push({
        x,
        y,
        vx,
        vy,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 7,
        color:
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.18,
        tiltPhase: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.08,
        shape: shapes[i % shapes.length],
        alpha: 0.95
      });
    }

    const startTime = performance.now();
    const TOTAL_DURATION_MS = 4400;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      const globalFade =
        elapsed > TOTAL_DURATION_MS - 1000
          ? Math.max(0, (TOTAL_DURATION_MS - elapsed) / 1000)
          : 1;

      particles.forEach((p) => {
        p.vy += 0.22; // gravity
        p.vx *= 0.992; // air drag
        p.x += p.vx + Math.sin(p.tiltPhase) * 0.6;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.tiltPhase += p.tiltSpeed;

        if (p.y > height + 30 || globalFade <= 0) return;

        ctx.save();
        ctx.globalAlpha = p.alpha * globalFade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.cos(p.tiltPhase) * 0.85 + 0.15);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.6);
        } else if (p.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -p.h / 2);
          ctx.lineTo(p.w / 2, 0);
          ctx.lineTo(0, p.h / 2);
          ctx.lineTo(-p.w / 2, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      if (elapsed < TOTAL_DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isOpen, prefersReducedMotion]);

  const unlockedBadges = achievements.filter((a) => a.status.unlocked).slice(0, 3);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {!prefersReducedMotion && (
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="fixed inset-0 z-[70] pointer-events-none"
            />
          )}

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.22 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-[#0B1F15]/55 backdrop-blur-sm p-4 flex items-center justify-center overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="quiz-celebration-title"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.9, y: 18 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.95, y: 10 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : { type: 'spring', stiffness: 320, damping: 24 }
              }
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg glass-modal rounded-3xl p-6 sm:p-8 text-center space-y-5 border border-white/95 shadow-2xl"
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="উদযাপন বার্তা বন্ধ করুন"
                className="absolute top-4 right-4 inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/75 hover:bg-white text-[#3F5247] hover:text-[#132219] border border-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Celebratory Trophy Emblem */}
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <motion.div
                  initial={prefersReducedMotion ? false : { scale: 0.6, rotate: -12 }}
                  animate={prefersReducedMotion ? false : { scale: 1, rotate: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 280,
                    damping: 16,
                    delay: 0.08
                  }}
                  className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#DCFCE7] via-[#BBF7D0] to-[#FEF3C7] border border-white shadow-lg flex items-center justify-center text-[#15803D]"
                >
                  <Trophy className="w-10 h-10 text-[#B45309]" />
                </motion.div>
                <span className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-xl bg-[#15803D] text-white flex items-center justify-center shadow-md">
                  <Sparkles className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>পোস্ট-টেস্ট মূল্যায়ন সফলভাবে সম্পন্ন</span>
                </div>
                <h2
                  id="quiz-celebration-title"
                  className="text-2xl sm:text-3xl font-bold text-[#132219] tracking-tight [text-wrap:balance]"
                >
                  অভিনন্দন! আপনি উত্তীর্ণ হয়েছেন
                </h2>
                <p className="text-xs sm:text-sm text-[#3F5247] font-medium">
                  {courseTitle}
                </p>
              </div>

              {/* Score Card Strip */}
              <div className="p-4 rounded-2xl bg-[#ECFDF5]/90 border border-[#BBF7D0] flex items-center justify-around gap-4">
                <div>
                  <div className="text-[11px] font-medium text-[#3F5247]">
                    অর্জিত স্কোর
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
                    {toBengaliDigits(score)} / {toBengaliDigits(total)}
                  </div>
                </div>
                <div className="w-px h-10 bg-[#BBF7D0]" aria-hidden="true" />
                <div>
                  <div className="text-[11px] font-medium text-[#3F5247]">
                    শতকরা হার
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D]">
                    {toBengaliDigits(percentage)}%
                  </div>
                </div>
                <div className="w-px h-10 bg-[#BBF7D0]" aria-hidden="true" />
                <div>
                  <div className="text-[11px] font-medium text-[#3F5247]">
                    সনদ স্ট্যাটাস
                  </div>
                  <div className="text-sm font-bold text-[#15803D] mt-1">
                    আনলকড
                  </div>
                </div>
              </div>

              {unlockedBadges.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                  {unlockedBadges.map((b) => (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2C3E33]"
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
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onOpenCertificate}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>সার্টিফিকেট সংগ্রহ করুন</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <span>বিস্তারিত ফলাফল দেখুন</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
