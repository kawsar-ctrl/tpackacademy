import type { QuizResult } from '../types/lms';
import { generateCertificateId } from './lmsHelpers';

export const MAX_QUIZ_RETRIES_PER_CYCLE = 3;

export function getCooldownSecondsForFailure(failedCount: number): number {
  if (failedCount <= 1) return 120; // ২ মিনিট (প্রথমবার অনুত্তীর্ণ হলে)
  if (failedCount === 2) return 300; // ৫ মিনিট (দ্বিতীয়বার অনুত্তীর্ণ হলে)
  return 600; // ১০ মিনিট (সর্বোচ্চ ৩ বার সীমা পূর্ণ হলে)
}

export interface QuizRetryEvaluation {
  failedAttempts: number;
  maxRetries: number;
  retriesRemaining: number;
  isMaxRetriesReached: boolean;
  cooldownRemainingSec: number;
  cooldownTotalSec: number;
  isInCooldown: boolean;
  hasReviewedMaterialsAfterFail: boolean;
  isRetakeBlocked: boolean;
  canUnlockNewCycle: boolean;
}

export function evaluateQuizRetryState(
  savedResult: QuizResult | undefined,
  nowMs: number,
  recentStudyAtMs?: number
): QuizRetryEvaluation {
  if (!savedResult || savedResult.passed) {
    return {
      failedAttempts: 0,
      maxRetries: MAX_QUIZ_RETRIES_PER_CYCLE,
      retriesRemaining: MAX_QUIZ_RETRIES_PER_CYCLE,
      isMaxRetriesReached: false,
      cooldownRemainingSec: 0,
      cooldownTotalSec: 0,
      isInCooldown: false,
      hasReviewedMaterialsAfterFail: false,
      isRetakeBlocked: false,
      canUnlockNewCycle: false
    };
  }

  const failedAttempts = savedResult.failedAttempts ?? 0;
  if (failedAttempts <= 0) {
    return {
      failedAttempts: 0,
      maxRetries: MAX_QUIZ_RETRIES_PER_CYCLE,
      retriesRemaining: MAX_QUIZ_RETRIES_PER_CYCLE,
      isMaxRetriesReached: false,
      cooldownRemainingSec: 0,
      cooldownTotalSec: 0,
      isInCooldown: false,
      hasReviewedMaterialsAfterFail: false,
      isRetakeBlocked: false,
      canUnlockNewCycle: false
    };
  }

  const isMaxRetriesReached = failedAttempts >= MAX_QUIZ_RETRIES_PER_CYCLE;
  const retriesRemaining = Math.max(
    0,
    MAX_QUIZ_RETRIES_PER_CYCLE - failedAttempts
  );
  const lastFailedAtMs = savedResult.lastFailedAtMs ?? 0;
  const cooldownUntilMs = savedResult.cooldownUntilMs ?? 0;
  const cooldownRemainingSec = Math.max(
    0,
    Math.ceil((cooldownUntilMs - nowMs) / 1000)
  );
  const cooldownTotalSec = getCooldownSecondsForFailure(failedAttempts);
  const isInCooldown = cooldownRemainingSec > 0;

  const reviewedTimestamp = Math.max(
    savedResult.reviewedMaterialsAtMs ?? 0,
    recentStudyAtMs ?? 0
  );
  const hasReviewedMaterialsAfterFail =
    lastFailedAtMs > 0 && reviewedTimestamp > lastFailedAtMs;

  if (isMaxRetriesReached) {
    const canUnlockNewCycle = !isInCooldown || hasReviewedMaterialsAfterFail;
    return {
      failedAttempts,
      maxRetries: MAX_QUIZ_RETRIES_PER_CYCLE,
      retriesRemaining: 0,
      isMaxRetriesReached: true,
      cooldownRemainingSec,
      cooldownTotalSec,
      isInCooldown,
      hasReviewedMaterialsAfterFail,
      isRetakeBlocked: true,
      canUnlockNewCycle
    };
  }

  return {
    failedAttempts,
    maxRetries: MAX_QUIZ_RETRIES_PER_CYCLE,
    retriesRemaining,
    isMaxRetriesReached: false,
    cooldownRemainingSec,
    cooldownTotalSec,
    isInCooldown,
    hasReviewedMaterialsAfterFail,
    isRetakeBlocked: isInCooldown,
    canUnlockNewCycle: false
  };
}

export function buildNextQuizResult(params: {
  courseId: string;
  score: number;
  total: number;
  passed: boolean;
  existingResult?: QuizResult;
  nowMs?: number;
}): QuizResult {
  const { courseId, score, total, passed, existingResult } = params;
  const nowMs = params.nowMs ?? Date.now();
  const prevAttempts = existingResult?.attemptCount ?? 0;
  const prevFails =
    existingResult && !existingResult.passed
      ? (existingResult.failedAttempts ?? 0)
      : 0;

  const base: QuizResult = {
    courseId,
    score,
    total,
    percentage: total > 0 ? Math.round((score / total) * 100) : 0,
    passed,
    completedAt: new Date(nowMs).toLocaleDateString('bn-BD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }),
    certificateId:
      existingResult?.certificateId ?? generateCertificateId(courseId),
    attemptCount: prevAttempts + 1
  };

  if (passed) {
    return {
      ...base,
      failedAttempts: 0
    };
  }

  const nextFails = prevFails + 1;
  const cooldownSec = getCooldownSecondsForFailure(nextFails);
  return {
    ...base,
    failedAttempts: nextFails,
    lastFailedAtMs: nowMs,
    cooldownUntilMs: nowMs + cooldownSec * 1000
  };
}

export function clearQuizRetryLock(
  existingResult: QuizResult,
  nowMs = Date.now()
): QuizResult {
  return {
    courseId: existingResult.courseId,
    score: existingResult.score,
    total: existingResult.total,
    percentage: existingResult.percentage,
    passed: existingResult.passed,
    completedAt: existingResult.completedAt,
    certificateId: existingResult.certificateId,
    attemptCount: existingResult.attemptCount ?? 0,
    failedAttempts: 0,
    reviewedMaterialsAtMs: nowMs
  };
}
