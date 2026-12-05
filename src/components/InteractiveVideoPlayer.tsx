import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Captions,
  CheckCircle2,
  FileText,
  HardDriveDownload,
  HelpCircle,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  WifiOff
} from 'lucide-react';
import {
  Course,
  ExplainerScene,
  Lesson,
  StoredLessonVideoCheckpoint
} from '../types/lms';
import { formatTimeBn, toBengaliDigits } from '../utils/lmsHelpers';
import {
  buildLessonExplainerScenes,
  findActiveExplainerScene
} from '../utils/explainerEngine';
import {
  buildInVideoQuizzesForLesson,
  type InVideoCheckpointQuiz
} from '../utils/inVideoQuizGenerator';
import {
  fetchSceneTtsAudioBlob,
  getLessonCachedSceneCount,
  getSavedTtsVoicePreference,
  invalidateCachedTtsBlob,
  prefetchLessonTtsAudio,
  resolveApiUrl,
  saveTtsVoicePreference,
  TtsFetchError,
  type TtsVoiceName
} from '../utils/ttsCache';
import {
  pauseSwAutoPrecache,
  resumeSwAutoPrecache,
  subscribeSwAudioPrecacheProgress,
  triggerLessonSwAudioPrecache
} from '../utils/swAudioPrecache';

const VIDEO_PROGRESS_STORAGE_KEY = 'tpack-video-checkpoints-v1';

interface StoredLessonVideoState {
  maxWatchedSec: number;
  answeredIds: string[];
}

function loadLessonVideoState(lessonId: string): StoredLessonVideoState | null {
  try {
    const raw = window.localStorage.getItem(VIDEO_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, StoredLessonVideoState>;
    return parsed?.[lessonId] ?? null;
  } catch {
    return null;
  }
}

function saveLessonVideoState(
  lessonId: string,
  state: StoredLessonVideoState
): void {
  try {
    const raw = window.localStorage.getItem(VIDEO_PROGRESS_STORAGE_KEY);
    const parsed: Record<string, StoredLessonVideoState> = raw
      ? (JSON.parse(raw) as Record<string, StoredLessonVideoState>)
      : {};
    parsed[lessonId] = state;
    window.localStorage.setItem(
      VIDEO_PROGRESS_STORAGE_KEY,
      JSON.stringify(parsed)
    );
  } catch {
    // Ignore storage quota errors
  }
}

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const VOICE_OPTIONS: { id: TtsVoiceName; label: string }[] = [
  { id: 'Kore', label: 'কণ্ঠ: কোর (স্পষ্ট)' },
  { id: 'Zephyr', label: 'কণ্ঠ: জেফির (কোমল)' },
  { id: 'Puck', label: 'কণ্ঠ: পাক (উদ্দীপক)' }
];

interface InteractiveVideoPlayerProps {
  course?: Course;
  lesson: Lesson;
  isCompleted: boolean;
  nextLessonTitle?: string;
  cloudVideoState?: StoredLessonVideoCheckpoint;
  onVideoStateChange?: (
    lessonId: string,
    state: StoredLessonVideoCheckpoint
  ) => void;
  onGoToNextLesson?: () => void;
  onToggleComplete: () => void;
  onStudySecondsTick?: (seconds: number) => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 540;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth - 12) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 3))}…`;
    }
  }
  return lines;
}

function playSoftSceneChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const audioCtx = new AudioCtx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      659.25,
      audioCtx.currentTime + 0.14
    );
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.04, audioCtx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.24);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.26);
    window.setTimeout(() => {
      void audioCtx.close().catch(() => {});
    }, 350);
  } catch {
    // Audio playback optional in restricted environments
  }
}

const MAX_VOICE_ANSWER_SECONDS = 20;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('অডিও ফাইল প্রসেস করা যায়নি।'));
    reader.readAsDataURL(blob);
  });
}

export const InteractiveVideoPlayer: React.FC<InteractiveVideoPlayerProps> = ({
  course,
  lesson,
  isCompleted,
  nextLessonTitle,
  cloudVideoState,
  onVideoStateChange,
  onGoToNextLesson,
  onToggleComplete,
  onStudySecondsTick
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [voiceName, setVoiceName] = useState<TtsVoiceName>(() =>
    getSavedTtsVoicePreference()
  );
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [cachedScenesCount, setCachedScenesCount] = useState(0);
  const [isPrefetchingLesson, setIsPrefetchingLesson] = useState(false);
  const [prefetchProgress, setPrefetchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [audioRetryNonce, setAudioRetryNonce] = useState(0);
  const [audioSyncedSceneId, setAudioSyncedSceneId] = useState<string | null>(null);

  const checkpoints = useMemo<InVideoCheckpointQuiz[]>(
    () => buildInVideoQuizzesForLesson(lesson, course),
    [lesson, course]
  );

  const [answeredCheckpointIds, setAnsweredCheckpointIds] = useState<string[]>(
    () => {
      if (isCompleted) return checkpoints.map((c) => c.id);
      const local = loadLessonVideoState(lesson.id)?.answeredIds ?? [];
      const cloud = cloudVideoState?.answeredIds ?? [];
      return Array.from(new Set([...local, ...cloud]));
    }
  );
  const [maxWatchedSec, setMaxWatchedSec] = useState<number>(() => {
    if (isCompleted) return lesson.durationSec;
    const localMax = loadLessonVideoState(lesson.id)?.maxWatchedSec ?? 0;
    const cloudMax = cloudVideoState?.maxWatchedSec ?? 0;
    return Math.min(lesson.durationSec, Math.max(localMax, cloudMax));
  });
  const [activeCheckpoint, setActiveCheckpoint] =
    useState<InVideoCheckpointQuiz | null>(null);
  const [checkpointSelectedIdx, setCheckpointSelectedIdx] = useState<
    number | null
  >(null);
  const [checkpointSolved, setCheckpointSolved] = useState(false);
  const [seekBlockedHint, setSeekBlockedHint] = useState<string | null>(null);
  const [voiceRecordingState, setVoiceRecordingState] = useState<
    'idle' | 'recording' | 'validating'
  >('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingCancelledRef = useRef(false);

  const phaseRef = useRef(0);
  const studyTickBufferRef = useRef(0);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const maxWatchedSecRef = useRef(maxWatchedSec);
  maxWatchedSecRef.current = maxWatchedSec;
  const answeredIdsRef = useRef(answeredCheckpointIds);
  answeredIdsRef.current = answeredCheckpointIds;
  const isCompletedRef = useRef(isCompleted);
  isCompletedRef.current = isCompleted;
  const onToggleCompleteRef = useRef(onToggleComplete);
  onToggleCompleteRef.current = onToggleComplete;
  const onVideoStateChangeRef = useRef(onVideoStateChange);
  onVideoStateChangeRef.current = onVideoStateChange;
  const lastCloudEmitRef = useRef<{
    lessonId: string;
    maxWatchedSec: number;
    answeredKey: string;
  } | null>(null);
  const autoCompletedLessonRef = useRef<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const inflightFetchRef = useRef<
    Map<
      string,
      Promise<{ kind: 'audio'; url: string; source: 'ram' | 'indexeddb' | 'network' }>
    >
  >(new Map());
  const usingSpeechFallbackRef = useRef(false);
  const speechFallbackActiveRef = useRef(false);
  const speechAbortRef = useRef<(() => void) | null>(null);
  const lessonPrefetchAbortRef = useRef<AbortController | null>(null);
  const activePlaybackFetchCountRef = useRef(0);
  const autoRetryDoneScenesRef = useRef<Set<string>>(new Set());
  const autoRetryTimerRef = useRef<number | null>(null);

  const scenes = useMemo<ExplainerScene[]>(
    () => buildLessonExplainerScenes(lesson, course),
    [lesson, course]
  );

  const unlockAudioPlayback = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      audioRef.current = el;
    }
    const audio = audioRef.current;
    if (audioUnlockedRef.current) return;
    try {
      const hadRealSrc =
        Boolean(audio.src) &&
        audio.src !== SILENT_WAV_DATA_URI &&
        !audio.src.startsWith('data:audio/wav');
      if (!hadRealSrc) {
        audio.onerror = null;
        audio.onended = null;
        audio.ontimeupdate = null;
        audio.onloadedmetadata = null;
        audio.src = SILENT_WAV_DATA_URI;
        audio.volume = 0.01;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (audio.src === SILENT_WAV_DATA_URI) {
                audio.pause();
              }
              audio.volume = 1;
              audioUnlockedRef.current = true;
            })
            .catch(() => {
              audio.volume = 1;
            });
        } else {
          audio.volume = 1;
          audioUnlockedRef.current = true;
        }
      }
    } catch {
      // Non-fatal in restricted browsers
    }
  }, []);

  const stopAllAudio = useCallback(() => {
    if (autoRetryTimerRef.current !== null) {
      window.clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
    if (speechAbortRef.current) {
      speechAbortRef.current();
      speechAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onerror = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    usingSpeechFallbackRef.current = false;
    speechFallbackActiveRef.current = false;
    setNeedsAudioTap(false);
    setAudioSyncedSceneId(null);
    setIsAudioLoading(false);
    setIsSpeaking(false);
  }, []);

  const stopMicrophoneCapture = useCallback((discard = false) => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    recordingCancelledRef.current = discard;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore already-stopped recorder
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (discard) {
      setVoiceRecordingState('idle');
      setRecordingSeconds(0);
    }
  }, []);

  const resetVoiceAnswerUi = useCallback(() => {
    stopMicrophoneCapture(true);
    setVoiceTranscript(null);
    setVoiceFeedback(null);
    setVoiceError(null);
  }, [stopMicrophoneCapture]);

  const markCheckpointSolved = useCallback((checkpointId: string) => {
    setCheckpointSolved(true);
    const nextIds = answeredIdsRef.current.includes(checkpointId)
      ? answeredIdsRef.current
      : [...answeredIdsRef.current, checkpointId];
    answeredIdsRef.current = nextIds;
    setAnsweredCheckpointIds(nextIds);
  }, []);

  const refreshLessonCachedCount = useCallback(async () => {
    const count = await getLessonCachedSceneCount(scenes, voiceName);
    setCachedScenesCount(count);
  }, [scenes, voiceName]);

  useEffect(() => {
    void refreshLessonCachedCount();
  }, [refreshLessonCachedCount]);

  const fetchSceneAudioUrl = useCallback(
    async (
      scene: ExplainerScene,
      voice: TtsVoiceName,
      priority: 'high' | 'normal' = 'high'
    ): Promise<{
      kind: 'audio';
      url: string;
      source: 'ram' | 'indexeddb' | 'network';
    }> => {
      const cacheKey = `${voice}::${scene.id}::${scene.narrationText}`;
      const cachedUrl = audioUrlCacheRef.current.get(cacheKey);
      if (cachedUrl) {
        return { kind: 'audio', url: cachedUrl, source: 'ram' };
      }

      const existingPromise = inflightFetchRef.current.get(cacheKey);
      if (existingPromise) {
        return existingPromise;
      }

      const requestPromise = (async (): Promise<{
        kind: 'audio';
        url: string;
        source: 'ram' | 'indexeddb' | 'network';
      }> => {
        activePlaybackFetchCountRef.current += 1;
        if (activePlaybackFetchCountRef.current === 1) {
          void pauseSwAutoPrecache();
        }
        try {
          const { blob, source } = await fetchSceneTtsAudioBlob({
            scene,
            voiceName: voice,
            lessonId: lesson.id,
            courseId: course?.id ?? 'unknown',
            priority
          });
          const objectUrl = URL.createObjectURL(blob);
          audioUrlCacheRef.current.set(cacheKey, objectUrl);
          void getLessonCachedSceneCount(scenes, voice).then((count) => {
            setCachedScenesCount(count);
          });
          return { kind: 'audio', url: objectUrl, source };
        } finally {
          inflightFetchRef.current.delete(cacheKey);
          activePlaybackFetchCountRef.current = Math.max(
            0,
            activePlaybackFetchCountRef.current - 1
          );
          if (activePlaybackFetchCountRef.current === 0) {
            void resumeSwAutoPrecache();
          }
        }
      })();

      inflightFetchRef.current.set(cacheKey, requestPromise);
      return requestPromise;
    },
    [lesson.id, course?.id, scenes]
  );

  const handleSaveCurrentLessonVoiceOffline = useCallback(async () => {
    if (isPrefetchingLesson) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setVoiceNotice(
        'অফলাইন থাকায় নতুন ভয়েস ডাউনলোড করা যাচ্ছে না। অনলাইনে এসে “অফলাইনে ভয়েস সেভ” চাপুন।'
      );
      return;
    }

    lessonPrefetchAbortRef.current?.abort();
    const controller = new AbortController();
    lessonPrefetchAbortRef.current = controller;

    setIsPrefetchingLesson(true);
    setPrefetchProgress({ done: 0, total: scenes.length });
    setVoiceNotice(null);

    try {
      const result = await prefetchLessonTtsAudio({
        lesson,
        course,
        voiceName,
        signal: controller.signal,
        onProgress: (done, total) => {
          setPrefetchProgress({ done, total });
        }
      });
      await refreshLessonCachedCount();
      if (result.failed > 0 && result.cached + result.alreadyCached === 0) {
        setVoiceNotice(
          'এই মুহূর্তে সার্ভার থেকে ভয়েস সংরক্ষণ করা যায়নি। একটু পরে আবার চেষ্টা করুন।'
        );
      } else {
        setVoiceNotice(
          `এই লেসনের বাংলা ভয়েস (${toBengaliDigits(
            result.cached + result.alreadyCached
          )}/${toBengaliDigits(result.total)}টি দৃশ্য) অফলাইন প্লেব্যাকের জন্য ডিভাইসে সেভ হয়েছে।`
        );
      }
    } finally {
      setIsPrefetchingLesson(false);
      setPrefetchProgress(null);
    }
  }, [
    isPrefetchingLesson,
    lesson,
    course,
    voiceName,
    scenes.length,
    refreshLessonCachedCount
  ]);

  // Reset playback and load saved checkpoint/watched state when switching lessons
  useEffect(() => {
    lessonPrefetchAbortRef.current?.abort();
    autoRetryDoneScenesRef.current.clear();
    setIsPrefetchingLesson(false);
    setPrefetchProgress(null);
    setIsPlaying(false);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    phaseRef.current = 0;
    studyTickBufferRef.current = 0;
    setTtsError(null);
    setVoiceNotice(null);
    setNeedsAudioTap(false);
    setActiveCheckpoint(null);
    setCheckpointSelectedIdx(null);
    setCheckpointSolved(false);
    setSeekBlockedHint(null);
    resetVoiceAnswerUi();
    autoCompletedLessonRef.current = isCompleted ? lesson.id : null;

    if (isCompleted) {
      const allIds = checkpoints.map((c) => c.id);
      setAnsweredCheckpointIds(allIds);
      answeredIdsRef.current = allIds;
      setMaxWatchedSec(lesson.durationSec);
      maxWatchedSecRef.current = lesson.durationSec;
    } else {
      const saved = loadLessonVideoState(lesson.id);
      const mergedIds = Array.from(
        new Set([
          ...(saved?.answeredIds ?? []),
          ...(cloudVideoState?.answeredIds ?? [])
        ])
      );
      const mergedMax = Math.min(
        lesson.durationSec,
        Math.max(saved?.maxWatchedSec ?? 0, cloudVideoState?.maxWatchedSec ?? 0)
      );
      setAnsweredCheckpointIds(mergedIds);
      answeredIdsRef.current = mergedIds;
      setMaxWatchedSec(mergedMax);
      maxWatchedSecRef.current = mergedMax;
    }

    lastCloudEmitRef.current = {
      lessonId: lesson.id,
      maxWatchedSec: cloudVideoState?.maxWatchedSec ?? 0,
      answeredKey: [...(cloudVideoState?.answeredIds ?? [])].sort().join(',')
    };

    stopAllAudio();
  }, [
    lesson.id,
    lesson.durationSec,
    isCompleted,
    checkpoints,
    stopAllAudio,
    resetVoiceAnswerUi
  ]);

  // Merge incoming cloud checkpoint state if updated externally
  useEffect(() => {
    if (!cloudVideoState || isCompleted) return;
    const incomingMax = Math.min(
      lesson.durationSec,
      cloudVideoState.maxWatchedSec ?? 0
    );
    const incomingIds = cloudVideoState.answeredIds ?? [];
    setMaxWatchedSec((prev) => {
      const next = Math.max(prev, incomingMax);
      maxWatchedSecRef.current = next;
      return next;
    });
    if (incomingIds.length > 0) {
      setAnsweredCheckpointIds((prev) => {
        const merged = Array.from(new Set([...prev, ...incomingIds]));
        if (merged.length === prev.length) return prev;
        answeredIdsRef.current = merged;
        return merged;
      });
    }
  }, [cloudVideoState, isCompleted, lesson.durationSec]);

  // Persist checkpoint & maxWatched progress cleanly (local + debounced cloud callback)
  useEffect(() => {
    const roundedMax = Math.round(maxWatchedSec);
    saveLessonVideoState(lesson.id, {
      maxWatchedSec,
      answeredIds: answeredCheckpointIds
    });

    if (!onVideoStateChangeRef.current) return;
    const answeredKey = [...answeredCheckpointIds].sort().join(',');
    const prevEmit = lastCloudEmitRef.current;
    const sameLesson = prevEmit?.lessonId === lesson.id;
    const answeredChanged = !sameLesson || prevEmit.answeredKey !== answeredKey;
    const watchedAdvanced =
      !sameLesson ||
      roundedMax - prevEmit.maxWatchedSec >= 5 ||
      (roundedMax >= Math.round(lesson.durationSec) &&
        roundedMax > prevEmit.maxWatchedSec);

    if (answeredChanged || watchedAdvanced) {
      lastCloudEmitRef.current = {
        lessonId: lesson.id,
        maxWatchedSec: roundedMax,
        answeredKey
      };
      onVideoStateChangeRef.current(lesson.id, {
        maxWatchedSec: roundedMax,
        answeredIds: answeredCheckpointIds
      });
    }
  }, [lesson.id, lesson.durationSec, maxWatchedSec, answeredCheckpointIds]);

  // Centralized progression guard: stops playback and triggers pop-up quiz when hitting an unanswered checkpoint
  const advancePlaybackTo = useCallback(
    (targetTime: number): boolean => {
      const clampedTarget = Math.max(0, Math.min(lesson.durationSec, targetTime));
      const pendingCheckpoint = checkpoints.find(
        (cp) =>
          !answeredIdsRef.current.includes(cp.id) &&
          clampedTarget >= cp.triggerSec
      );

      if (pendingCheckpoint) {
        stopAllAudio();
        currentTimeRef.current = pendingCheckpoint.triggerSec;
        setCurrentTime(pendingCheckpoint.triggerSec);
        setMaxWatchedSec((prev) => {
          const next = Math.max(prev, pendingCheckpoint.triggerSec);
          maxWatchedSecRef.current = next;
          return next;
        });
        setIsPlaying(false);
        setActiveCheckpoint(pendingCheckpoint);
        setCheckpointSelectedIdx(null);
        setCheckpointSolved(false);
        resetVoiceAnswerUi();
        return false;
      }

      currentTimeRef.current = clampedTarget;
      setCurrentTime(clampedTarget);
      if (clampedTarget > maxWatchedSecRef.current) {
        maxWatchedSecRef.current = clampedTarget;
        setMaxWatchedSec(clampedTarget);
      }

      const allAnswered = checkpoints.every((cp) =>
        answeredIdsRef.current.includes(cp.id)
      );
      if (
        clampedTarget >= lesson.durationSec - 0.25 &&
        allAnswered &&
        !isCompletedRef.current &&
        autoCompletedLessonRef.current !== lesson.id
      ) {
        autoCompletedLessonRef.current = lesson.id;
        onToggleCompleteRef.current();
      }
      return true;
    },
    [
      checkpoints,
      lesson.durationSec,
      lesson.id,
      stopAllAudio,
      resetVoiceAnswerUi
    ]
  );

  // Revoke object URLs and release mic on unmount
  useEffect(() => {
    const cache = audioUrlCacheRef.current;
    return () => {
      stopAllAudio();
      stopMicrophoneCapture(true);
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, [stopAllAudio, stopMicrophoneCapture]);

  // Active chapter & explainer scene based on current time
  const activeChapter = useMemo(() => {
    let current = lesson.chapters[0];
    for (const ch of lesson.chapters) {
      if (currentTime >= ch.timeSec) {
        current = ch;
      }
    }
    return current;
  }, [lesson.chapters, currentTime]);

  const activeScene = useMemo(
    () => findActiveExplainerScene(scenes, currentTime),
    [scenes, currentTime]
  );

  // Synced sentence-by-sentence Bengali caption matching audio progress
  const activeCaptionText = useMemo(() => {
    const sentences = activeScene.narrationText
      .split(/(?<=[।?!])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length <= 1) return activeScene.narrationText;

    const sceneDur = Math.max(1, activeScene.endSec - activeScene.startSec);
    const ratio = Math.max(
      0,
      Math.min(0.999, (currentTime - activeScene.startSec) / sceneDur)
    );
    const totalChars = sentences.reduce((sum, s) => sum + s.length, 0) || 1;
    const targetCharPos = ratio * totalChars;

    let cumulative = 0;
    for (let i = 0; i < sentences.length; i++) {
      cumulative += sentences[i].length;
      if (targetCharPos <= cumulative) {
        return sentences[i];
      }
    }
    return sentences[sentences.length - 1];
  }, [activeScene, currentTime]);

  // Listen to browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keep HTMLAudioElement playbackRate synchronized
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Proactively instruct Service Worker to precache current + next lesson audio files on mount & play
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const currentIdx = course?.lessons.findIndex((l) => l.id === lesson.id) ?? -1;
    const nextLesson =
      currentIdx >= 0 && course
        ? course.lessons[currentIdx + 1]
        : undefined;

    const swTimer = window.setTimeout(() => {
      void triggerLessonSwAudioPrecache(lesson, course, voiceName, nextLesson);
    }, 3000);

    const unsubscribe = subscribeSwAudioPrecacheProgress((progress) => {
      if (progress.lastLessonId === lesson.id || !progress.active) {
        void refreshLessonCachedCount();
      }
    });

    return () => {
      window.clearTimeout(swTimer);
      unsubscribe();
    };
  }, [lesson, course, voiceName, refreshLessonCachedCount]);

  // Client-side fallback prefetch if Service Worker is inactive when playback starts
  useEffect(() => {
    if (!isPlaying || isMuted) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (cachedScenesCount >= scenes.length) return;
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void prefetchLessonTtsAudio({
        lesson,
        course,
        voiceName,
        signal: controller.signal
      }).then(() => {
        if (!controller.signal.aborted) {
          void refreshLessonCachedCount();
        }
      });
    }, 1200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    isPlaying,
    isMuted,
    lesson,
    course,
    voiceName,
    scenes.length,
    cachedScenesCount,
    refreshLessonCachedCount
  ]);

  // Persistent Offline-First Bengali Voiceover + Resilient Speech Fallback + Audio-Synced Scene Progression
  useEffect(() => {
    if (!isPlaying || isMuted) {
      stopAllAudio();
      return;
    }

    let cancelled = false;
    setTtsError(null);
    setVoiceNotice(null);
    setNeedsAudioTap(false);
    setIsAudioLoading(true);
    playSoftSceneChime();

    const startSpeechFallback = (
      reason: 'offline' | 'api-error',
      errorDetail?: unknown
    ) => {
      if (cancelled) return;

      const fetchError =
        errorDetail instanceof TtsFetchError ? errorDetail : null;
      const isStaticHost = fetchError?.code === 'STATIC_FALLBACK';

      const sceneRetryKey = `${lesson.id}::${voiceName}::${activeScene.id}`;
      const canAutoRetry =
        reason === 'api-error' &&
        !isStaticHost &&
        (typeof navigator === 'undefined' || navigator.onLine !== false) &&
        !autoRetryDoneScenesRef.current.has(sceneRetryKey);

      const scheduleAutoRetryOnce = () => {
        if (!canAutoRetry) return false;
        autoRetryDoneScenesRef.current.add(sceneRetryKey);
        if (autoRetryTimerRef.current !== null) {
          window.clearTimeout(autoRetryTimerRef.current);
        }
        autoRetryTimerRef.current = window.setTimeout(() => {
          autoRetryTimerRef.current = null;
          if (!cancelled) {
            setAudioRetryNonce((n) => n + 1);
          }
        }, 3500);
        return true;
      };

      const subtitleOnlyNotice =
        reason === 'offline'
          ? 'অফলাইন মোড: এই ব্রাউজারে স্থানীয় বাংলা ভয়েস নেই — সাবটাইটেলসহ ভিডিও চলছে (অনলাইনে “অফলাইনে ভয়েস সেভ” করুন)।'
          : isStaticHost && fetchError?.message
            ? fetchError.message
            : canAutoRetry
              ? 'বাংলা সার্ভার ভয়েস লোড হচ্ছে — সাবটাইটেলসহ চলছে, স্বয়ংক্রিয়ভাবে পুনরায় চেষ্টা করা হচ্ছে…'
              : fetchError?.message
                ? `${fetchError.message} — সাবটাইটেলসহ ভিডিও চলছে।`
                : 'বাংলা ভয়েস এই মুহূর্তে লোড হয়নি — সাবটাইটেলসহ ভিডিও চলছে, “পুনরায় চেষ্টা” চাপুন।';

      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        usingSpeechFallbackRef.current = false;
        speechFallbackActiveRef.current = false;
        setIsAudioLoading(false);
        setIsSpeaking(false);
        setAudioSyncedSceneId(null);
        scheduleAutoRetryOnce();
        setVoiceNotice(subtitleOnlyNotice);
        return;
      }

      setIsAudioLoading(false);
      setAudioSyncedSceneId(null);

      let fallbackAborted = false;
      let startWatchdogId: number | null = null;
      let maxDurationWatchdogId: number | null = null;

      const cleanupFallback = () => {
        fallbackAborted = true;
        if (startWatchdogId !== null) {
          window.clearTimeout(startWatchdogId);
          startWatchdogId = null;
        }
        if (maxDurationWatchdogId !== null) {
          window.clearTimeout(maxDurationWatchdogId);
          maxDurationWatchdogId = null;
        }
        window.speechSynthesis.cancel();
        usingSpeechFallbackRef.current = false;
        speechFallbackActiveRef.current = false;
      };
      speechAbortRef.current = cleanupFallback;

      const getVoicesReady = (): Promise<SpeechSynthesisVoice[]> => {
        const current = window.speechSynthesis.getVoices();
        if (current.length > 0) return Promise.resolve(current);
        return new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.speechSynthesis.removeEventListener?.(
              'voiceschanged',
              finish
            );
            resolve(window.speechSynthesis.getVoices());
          };
          window.speechSynthesis.addEventListener?.('voiceschanged', finish);
          window.setTimeout(finish, 800);
        });
      };

      void (async () => {
        const voices = await getVoicesReady();
        if (cancelled || fallbackAborted) return;

        const bnVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('bn')) ??
          voices.find((v) => /bengali|bangla|বাংলা/i.test(v.name)) ??
          null;

        // CRITICAL: Never allow speechSynthesis to fall back to an English voice on fresh Chrome profiles.
        // If no native Bengali voice exists in this browser, run clean Bengali subtitle mode (+ 1 auto-retry when online).
        if (!bnVoice) {
          window.speechSynthesis.cancel();
          usingSpeechFallbackRef.current = false;
          speechFallbackActiveRef.current = false;
          setIsSpeaking(false);
          scheduleAutoRetryOnce();
          setVoiceNotice(subtitleOnlyNotice);
          return;
        }

        setVoiceNotice(
          reason === 'offline'
            ? 'অফলাইন মোড: এই লেসনের ভয়েস এখনো সেভ করা নেই — ব্রাউজার বাংলা ভয়েস ও সাবটাইটেলসহ চলছে।'
            : 'সার্ভার ভয়েস সাময়িকভাবে পাওয়া যায়নি — ব্রাউজার বাংলা ভয়েস ও সাবটাইটেলসহ চলছে।'
        );

        // Split by Bengali/standard sentence boundaries so Chrome never silently drops long utterances
        const sentences = activeScene.narrationText
          .split(/(?<=[।?!])\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const queue = sentences.length > 0 ? sentences : [activeScene.narrationText];

        usingSpeechFallbackRef.current = true;
        speechFallbackActiveRef.current = false;

        // If speech engine never starts within 1.6s, release timeline clamp so video never freezes
        startWatchdogId = window.setTimeout(() => {
          if (!fallbackAborted && !speechFallbackActiveRef.current) {
            usingSpeechFallbackRef.current = false;
            setIsSpeaking(false);
          }
        }, 1600);

        const sceneSpanSec = Math.max(8, activeScene.endSec - activeScene.startSec);
        maxDurationWatchdogId = window.setTimeout(() => {
          if (!fallbackAborted) {
            usingSpeechFallbackRef.current = false;
            speechFallbackActiveRef.current = false;
            setIsSpeaking(false);
          }
        }, (sceneSpanSec + 12) * 1000);

        window.speechSynthesis.cancel();

        const speakIndex = (idx: number) => {
          if (cancelled || fallbackAborted) return;
          if (idx >= queue.length) {
            cleanupFallback();
            setIsSpeaking(false);
            if (activeScene.index < scenes.length - 1) {
              const nextStart = scenes[activeScene.index + 1].startSec;
              advancePlaybackTo(nextStart);
            } else {
              advancePlaybackTo(lesson.durationSec);
              setIsPlaying(false);
            }
            return;
          }

          try {
            const utterance = new SpeechSynthesisUtterance(queue[idx]);
            utterance.voice = bnVoice;
            utterance.lang = bnVoice.lang || 'bn-BD';
            utterance.rate = playbackRate;
            utterance.pitch = 1;

            utterance.onstart = () => {
              if (cancelled || fallbackAborted) return;
              speechFallbackActiveRef.current = true;
              setIsSpeaking(true);
            };
            utterance.onend = () => {
              if (cancelled || fallbackAborted) return;
              speakIndex(idx + 1);
            };
            utterance.onerror = () => {
              if (cancelled || fallbackAborted) return;
              usingSpeechFallbackRef.current = false;
              speechFallbackActiveRef.current = false;
              setIsSpeaking(false);
            };

            window.speechSynthesis.speak(utterance);
          } catch {
            usingSpeechFallbackRef.current = false;
            speechFallbackActiveRef.current = false;
            setIsSpeaking(false);
          }
        };

        speakIndex(0);
      })();
    };

    const evictSceneAudioCache = (scene: ExplainerScene, voice: TtsVoiceName) => {
      const cacheKey = `${voice}::${scene.id}::${scene.narrationText}`;
      const oldUrl = audioUrlCacheRef.current.get(cacheKey);
      if (oldUrl) {
        audioUrlCacheRef.current.delete(cacheKey);
        URL.revokeObjectURL(oldUrl);
      }
      void invalidateCachedTtsBlob(voice, scene.narrationText);
    };

    const runSceneNarration = async () => {
      try {
        const result = await fetchSceneAudioUrl(activeScene, voiceName, 'high');
        if (cancelled) return;

        // Prefetch next scene audio in background at normal priority for zero-gap transitions
        const nextScene = scenes[activeScene.index + 1];
        if (nextScene && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          void fetchSceneAudioUrl(nextScene, voiceName, 'normal').catch(() => {});
        }

        if (!audioRef.current) {
          audioRef.current = new Audio();
          audioRef.current.preload = 'auto';
        }
        const audio = audioRef.current;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.ontimeupdate = null;
        audio.onended = null;
        audio.pause();
        audio.volume = 1;
        audio.src = result.url;
        audio.playbackRate = playbackRate;
        usingSpeechFallbackRef.current = false;
        speechFallbackActiveRef.current = false;

        const syncVisualTimeToAudio = () => {
          if (cancelled || !audio.duration || Number.isNaN(audio.duration)) return;
          const sceneSpan = Math.max(1, activeScene.endSec - activeScene.startSec);
          const ratio = Math.max(0, Math.min(0.995, audio.currentTime / audio.duration));
          const mappedTime = activeScene.startSec + ratio * sceneSpan;
          advancePlaybackTo(mappedTime);
        };

        audio.onloadedmetadata = () => {
          if (cancelled || !audio.duration || Number.isNaN(audio.duration)) return;
          const sceneSpan = Math.max(1, activeScene.endSec - activeScene.startSec);
          const initialRatio = Math.max(
            0,
            Math.min(0.9, (currentTimeRef.current - activeScene.startSec) / sceneSpan)
          );
          if (initialRatio > 0.04) {
            audio.currentTime = audio.duration * initialRatio;
          }
        };

        audio.ontimeupdate = syncVisualTimeToAudio;

        audio.onended = () => {
          if (cancelled) return;
          setIsSpeaking(false);
          setAudioSyncedSceneId(null);
          if (activeScene.index < scenes.length - 1) {
            const nextStart = scenes[activeScene.index + 1].startSec;
            advancePlaybackTo(nextStart);
          } else {
            advancePlaybackTo(lesson.durationSec);
            setIsPlaying(false);
          }
        };

        audio.onerror = () => {
          if (cancelled) return;
          const errCode = audio.error?.code;
          evictSceneAudioCache(activeScene, voiceName);
          setIsAudioLoading(false);
          setIsSpeaking(false);
          setAudioSyncedSceneId(null);
          startSpeechFallback(
            'api-error',
            new TtsFetchError(
              'SERVER_UNAVAILABLE',
              `অডিও প্লেয়ার ফাইলটি চালাতে পারেনি (কোড ${errCode ?? 'অজানা'})`
            )
          );
        };

        setAudioSyncedSceneId(activeScene.id);
        setIsAudioLoading(false);

        const tryPlay = async (retriedAbort = false): Promise<void> => {
          try {
            await audio.play();
            if (!cancelled) {
              audioUnlockedRef.current = true;
              setNeedsAudioTap(false);
              setIsSpeaking(true);
            }
          } catch (playErr) {
            if (cancelled) return;
            const errName =
              playErr instanceof DOMException
                ? playErr.name
                : playErr instanceof Error
                  ? playErr.name
                  : '';
            if (errName === 'NotAllowedError') {
              // Release timeline lock so visual captions continue, and invite 1-tap audio unlock
              setAudioSyncedSceneId(null);
              setIsSpeaking(false);
              setNeedsAudioTap(true);
              setVoiceNotice(
                'ব্রাউজারের অটোপ্লে নীতিমালার কারণে ভয়েস সাময়িকভাবে আটকে আছে — নিচের “ভয়েস চালু করুন” বোতামে চাপ দিন।'
              );
              return;
            }
            if (errName === 'AbortError' && !retriedAbort) {
              await new Promise((r) => window.setTimeout(r, 120));
              if (!cancelled) {
                await tryPlay(true);
              }
              return;
            }
            evictSceneAudioCache(activeScene, voiceName);
            setAudioSyncedSceneId(null);
            const errMsg =
              playErr instanceof Error && playErr.message
                ? playErr.message
                : 'ব্রাউজার অডিও প্লে করতে পারেনি';
            startSpeechFallback(
              'api-error',
              new TtsFetchError(
                'SERVER_UNAVAILABLE',
                `অডিও প্লেব্যাক ত্রুটি (${errName || 'PlaybackError'}): ${errMsg}`
              )
            );
          }
        };

        await tryPlay(false);
      } catch (err) {
        if (cancelled) return;
        setAudioSyncedSceneId(null);
        const isOffline =
          (err instanceof TtsFetchError && err.code === 'OFFLINE_NOT_CACHED') ||
          (typeof navigator !== 'undefined' && navigator.onLine === false);
        const normalizedErr =
          err instanceof TtsFetchError
            ? err
            : new TtsFetchError(
                isOffline ? 'OFFLINE_NOT_CACHED' : 'NETWORK',
                err instanceof Error && err.message
                  ? `বাংলা ভয়েস লোড ত্রুটি: ${err.message}`
                  : 'বাংলা ভয়েস লোড করা যায়নি।'
              );
        startSpeechFallback(isOffline ? 'offline' : 'api-error', normalizedErr);
      }
    };

    void runSceneNarration();

    return () => {
      cancelled = true;
      if (autoRetryTimerRef.current !== null) {
        window.clearTimeout(autoRetryTimerRef.current);
        autoRetryTimerRef.current = null;
      }
      if (speechAbortRef.current) {
        speechAbortRef.current();
        speechAbortRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [
    isPlaying,
    isMuted,
    activeScene,
    scenes,
    voiceName,
    lesson.id,
    lesson.durationSec,
    audioRetryNonce,
    fetchSceneAudioUrl,
    stopAllAudio,
    advancePlaybackTo
  ]);

  // Playback timer + real study time reporter
  // When Gemini audio is actively driving the current scene (`audioSyncedSceneId === activeScene.id`),
  // audio.ontimeupdate drives `currentTime` so narration never gets cut off mid-sentence.
  useEffect(() => {
    if (!isPlaying) return;
    const isAudioDrivingTimeline =
      !isMuted &&
      !ttsError &&
      !needsAudioTap &&
      !usingSpeechFallbackRef.current &&
      (isAudioLoading || audioSyncedSceneId === activeScene.id);

    const interval = window.setInterval(() => {
      studyTickBufferRef.current += 0.25;
      if (studyTickBufferRef.current >= 5 && onStudySecondsTick) {
        const whole = Math.floor(studyTickBufferRef.current);
        studyTickBufferRef.current -= whole;
        onStudySecondsTick(whole);
      }

      if (isAudioDrivingTimeline) {
        return;
      }

      const prevTime = currentTimeRef.current;
      let nextTime = prevTime + 0.25 * playbackRate;
      if (
        usingSpeechFallbackRef.current &&
        speechFallbackActiveRef.current &&
        nextTime >= activeScene.endSec - 0.1
      ) {
        nextTime = Math.min(prevTime, activeScene.endSec - 0.1);
      }
      if (nextTime >= lesson.durationSec) {
        advancePlaybackTo(lesson.durationSec);
        setIsPlaying(false);
        return;
      }
      advancePlaybackTo(nextTime);
    }, 250);

    return () => {
      window.clearInterval(interval);
      if (studyTickBufferRef.current >= 1 && onStudySecondsTick) {
        const whole = Math.floor(studyTickBufferRef.current);
        studyTickBufferRef.current = 0;
        onStudySecondsTick(whole);
      }
    };
  }, [
    isPlaying,
    isMuted,
    isAudioLoading,
    needsAudioTap,
    ttsError,
    audioSyncedSceneId,
    activeScene.id,
    activeScene.endSec,
    playbackRate,
    lesson.durationSec,
    onStudySecondsTick,
    advancePlaybackTo
  ]);

  // Multi-Scene Animated Explainer Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (
      canvas.width !== LOGICAL_W * dpr ||
      canvas.height !== LOGICAL_H * dpr
    ) {
      canvas.width = LOGICAL_W * dpr;
      canvas.height = LOGICAL_H * dpr;
    }

    let animId = 0;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const drawThemeDiagram = (cx: number, cy: number, scale: number, t: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      const theme = lesson.visualTheme;

      if (theme === 'tpack-venn') {
        const r = 92;
        const pulse = 1 + 0.028 * Math.sin(t * 1.4);
        const circles = [
          { dx: 0, dy: -48, color: 'rgba(56, 189, 248, 0.24)', stroke: '#38BDF8', label: 'TK (প্রযুক্তি)', lx: 0, ly: -115 },
          { dx: -54, dy: 38, color: 'rgba(34, 197, 94, 0.24)', stroke: '#4ADE80', label: 'PK (পেডাগজি)', lx: -120, ly: 82 },
          { dx: 54, dy: 38, color: 'rgba(250, 204, 21, 0.22)', stroke: '#FACC15', label: 'CK (বিষয়জ্ঞান)', lx: 120, ly: 82 }
        ];
        circles.forEach((c) => {
          ctx.fillStyle = c.color;
          ctx.strokeStyle = c.stroke;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(c.dx, c.dy, r * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ECFDF5';
          ctx.font = '600 13px "Hind Siliguri", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(c.label, c.lx, c.ly);
        });

        ctx.fillStyle = 'rgba(21, 128, 61, 0.9)';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 10, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 14px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TPACK', 0, 15);
      } else if (theme === 'digital-media') {
        drawRoundedRect(ctx, -210, -105, 175, 195, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ECFDF5';
        ctx.font = '700 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('১. ডিজিটাল প্রস্তুতি', -194, -72);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '500 11.5px "Hind Siliguri", sans-serif';
        ctx.fillText('• ভিজ্যুয়াল স্লাইড (২৪pt+)', -194, -38);
        ctx.fillText('• ১–৫ মি. মাইক্রো-ভিডিও', -194, -8);
        ctx.fillText('• অফলাইন ব্যাকআপ প্যাক', -194, 22);

        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-28, -8);
        ctx.lineTo(30, -8);
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
          const p = (t * 0.65 + i / 3) % 1;
          ctx.fillStyle = '#86EFAC';
          ctx.beginPath();
          ctx.arc(-26 + p * 54, -8, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        drawRoundedRect(ctx, 35, -105, 178, 195, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = '#4ADE80';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ECFDF5';
        ctx.font = '700 13px "Hind Siliguri", sans-serif';
        ctx.fillText('২. শ্রেণিকক্ষে প্রয়োগ', 51, -72);
        ctx.fillStyle = '#86EFAC';
        ctx.font = '500 11.5px "Hind Siliguri", sans-serif';
        ctx.fillText('• লাইভ পোল ও অনুশীলন', 51, -38);
        ctx.fillText('• দলীয় সমস্যা সমাধান', 51, -8);
        ctx.fillText('• তাৎক্ষণিক ফিডব্যাক', 51, 22);
      } else if (theme === 'pedagogy-5e') {
        const radius = 108;
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.2)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        const arcStart = t * 0.5;
        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, radius, arcStart, arcStart + Math.PI * 0.85);
        ctx.stroke();

        const stages = [
          '১. Engage',
          '২. Explore',
          '৩. Explain',
          '৪. Elaborate',
          '৫. Evaluate'
        ];
        const activeNode = Math.floor((t * 0.45) % stages.length);
        stages.forEach((label, idx) => {
          const angle = -Math.PI / 2 + (idx * Math.PI * 2) / stages.length;
          const nx = Math.cos(angle) * radius;
          const ny = Math.sin(angle) * radius;
          const isNodeActive = idx === activeNode;

          ctx.fillStyle = isNodeActive ? '#15803D' : '#0F261A';
          ctx.strokeStyle = isNodeActive ? '#FFFFFF' : '#4ADE80';
          ctx.lineWidth = isNodeActive ? 3 : 2;
          ctx.beginPath();
          ctx.arc(nx, ny, isNodeActive ? 17 : 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isNodeActive ? '#FFFFFF' : '#DCFCE7';
          ctx.font = `${isNodeActive ? '700' : '600'} 12px "Hind Siliguri", sans-serif`;
          ctx.textAlign = nx < -20 ? 'right' : nx > 20 ? 'left' : 'center';
          const lx = nx < -20 ? nx - 22 : nx > 20 ? nx + 22 : nx;
          const ly = ny < -55 ? ny - 22 : ny > 55 ? ny + 28 : ny + 4;
          ctx.fillText(label, lx, ly);
        });

        ctx.fillStyle = '#DCFCE7';
        ctx.font = '700 15px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('5E শিখন চক্র', 0, 5);
      } else if (theme === 'assessment-rubric') {
        drawRoundedRect(ctx, -205, -120, 410, 240, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ECFDF5';
        ctx.font = '700 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('৪-স্তরের মূল্যায়ন রুব্রিক ম্যাট্রিক্স', -185, -88);

        const criteria = ['বিষয়গত নির্ভুলতা', 'দলীয় সহযোগিতা', 'বিশ্লেষণ ও যুক্তি', 'উপস্থাপনা'];
        criteria.forEach((rowLabel, idx) => {
          const ry = -56 + idx * 42;
          ctx.fillStyle = '#CBD5E1';
          ctx.font = '500 11.5px "Hind Siliguri", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(rowLabel, -185, ry + 16);

          for (let lvl = 0; lvl < 4; lvl++) {
            const bx = -45 + lvl * 58;
            const activeIdx = Math.floor((t * 0.6 + idx) % 4);
            const isHighlighted = lvl <= Math.max(1, activeIdx);
            drawRoundedRect(ctx, bx, ry, 50, 24, 6);
            ctx.fillStyle = isHighlighted
              ? 'rgba(34, 197, 94, 0.28)'
              : 'rgba(255,255,255,0.06)';
            ctx.fill();
            ctx.strokeStyle = isHighlighted ? '#22C55E' : '#334155';
            ctx.lineWidth = 1.25;
            ctx.stroke();

            ctx.fillStyle = isHighlighted ? '#86EFAC' : '#94A3B8';
            ctx.font = '600 10.5px "Hind Siliguri", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`স্তর ${toBengaliDigits(lvl + 1)}`, bx + 25, ry + 16);
          }
        });
      } else if (theme === 'classroom-collab') {
        const nodes = [
          { x: -125, y: -72, title: 'Critical Thinking', sub: 'বিশ্লেষণী চিন্তা' },
          { x: 125, y: -72, title: 'Creativity', sub: 'সৃজনশীলতা' },
          { x: -125, y: 72, title: 'Collaboration', sub: 'দলীয় সমন্বয়' },
          { x: 125, y: 72, title: 'Communication', sub: 'কার্যকর যোগাযোগ' }
        ];
        nodes.forEach((n, idx) => {
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(n.x, n.y);
          ctx.stroke();

          const p = (t * 0.55 + idx * 0.25) % 1;
          ctx.fillStyle = '#86EFAC';
          ctx.beginPath();
          ctx.arc(n.x * p, n.y * p, 3.5, 0, Math.PI * 2);
          ctx.fill();

          drawRoundedRect(ctx, n.x - 76, n.y - 26, 152, 52, 10);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.fill();
          ctx.strokeStyle = '#4ADE80';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#ECFDF5';
          ctx.font = '600 11.5px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(n.title, n.x, n.y - 3);
          ctx.fillStyle = '#86EFAC';
          ctx.font = '500 11px "Hind Siliguri", sans-serif';
          ctx.fillText(n.sub, n.x, n.y + 15);
        });

        ctx.fillStyle = '#15803D';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('সক্রিয় ক্লাস', 0, 4);
      } else {
        const radius = 104;
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.24)';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        const startA = t * 0.5;
        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, radius, startA, startA + Math.PI * 1.1);
        ctx.stroke();

        const steps = ['১. Plan', '২. Act', '৩. Observe', '৪. Reflect'];
        steps.forEach((label, idx) => {
          const angle = -Math.PI / 2 + (idx * Math.PI * 2) / steps.length;
          const nx = Math.cos(angle) * radius;
          const ny = Math.sin(angle) * radius;

          ctx.fillStyle = '#0F261A';
          ctx.strokeStyle = '#4ADE80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(nx, ny, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ECFDF5';
          ctx.font = '600 12px "Hind Siliguri", sans-serif';
          ctx.textAlign = nx < -15 ? 'right' : nx > 15 ? 'left' : 'center';
          const lx = nx < -15 ? nx - 20 : nx > 15 ? nx + 20 : nx;
          const ly = ny < -45 ? ny - 20 : ny > 45 ? ny + 26 : ny + 4;
          ctx.fillText(label, lx, ly);
        });

        ctx.fillStyle = '#DCFCE7';
        ctx.font = '700 14px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('গবেষণা ও উন্নয়ন', 0, 5);
      }
      ctx.restore();
    };

    const drawFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (isPlaying && !prefersReducedMotion) {
        phaseRef.current += 0.024 * playbackRate;
      }
      const t = phaseRef.current + currentTime * 0.35;
      const sceneDuration = Math.max(1, activeScene.endSec - activeScene.startSec);
      const sceneProgress = Math.max(
        0,
        Math.min(1, (currentTime - activeScene.startSec) / sceneDuration)
      );

      // Background studio gradient
      const grad = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
      grad.addColorStop(0, '#0B1F15');
      grad.addColorStop(0.55, '#123322');
      grad.addColorStop(1, '#1A442E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle architectural dot grid
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let gx = 32; gx < LOGICAL_W; gx += 40) {
        for (let gy = 32; gy < LOGICAL_H; gy += 40) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Soft studio ambient ring
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.09)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(820, 110, 140 + Math.sin(t * 0.7) * 6, 0, Math.PI * 2);
      ctx.stroke();

      // Top studio bar inside canvas
      drawRoundedRect(ctx, 24, 18, 430, 34, 10);
      ctx.fillStyle = 'rgba(10, 22, 16, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#86EFAC';
      ctx.font = '700 12px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(activeScene.badgeLabel, 38, 39);

      // Top-right animated voice equalizer bars when playing
      const eqX = LOGICAL_W - 140;
      drawRoundedRect(ctx, eqX, 18, 116, 34, 10);
      ctx.fillStyle = 'rgba(10, 22, 16, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.stroke();

      for (let b = 0; b < 5; b++) {
        const barH =
          isPlaying && !isMuted
            ? 5 + Math.abs(Math.sin(t * 4.5 + b * 1.1)) * 12
            : 4;
        ctx.fillStyle = isPlaying && !isMuted ? '#4ADE80' : '#64748B';
        ctx.fillRect(eqX + 14 + b * 6, 35 - barH / 2, 3, barH);
      }
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 11px "Hind Siliguri", sans-serif';
      ctx.fillText(
        isPlaying
          ? isMuted
            ? 'মিউট মোড'
            : isAudioLoading
              ? 'ভয়েস তৈরি হচ্ছে'
              : 'বাংলা ব্যাখ্যা'
          : 'এক্সপ্লেইনার',
        eqX + 48,
        39
      );

      // SCENE-SPECIFIC ANIMATED LAYOUT
      if (activeScene.sceneKind === 'hook-intro') {
        // Left Column: Title + Hook
        ctx.fillStyle = '#86EFAC';
        ctx.font = '600 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        const subLines = wrapCanvasText(ctx, activeScene.subtitle, 460, 2);
        subLines.forEach((line, idx) => {
          ctx.fillText(line, 36, 98 + idx * 20);
        });

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 25px "Hind Siliguri", sans-serif';
        const headLines = wrapCanvasText(ctx, activeScene.headline, 465, 3);
        headLines.forEach((line, idx) => {
          ctx.fillText(line, 36, 152 + idx * 34);
        });

        // Summary callout panel
        drawRoundedRect(ctx, 36, 265, 465, 165, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#4ADE80';
        ctx.font = '700 12.5px "Hind Siliguri", sans-serif';
        ctx.fillText('আজকের এক্সপ্লেইনার ভিডিওতে যা শিখবেন', 54, 294);

        ctx.fillStyle = '#E2E8F0';
        ctx.font = '500 13.5px "Hind Siliguri", sans-serif';
        const sumLines = wrapCanvasText(
          ctx,
          lesson.material.summary,
          428,
          4
        );
        sumLines.forEach((line, idx) => {
          ctx.fillText(line, 54, 324 + idx * 23);
        });

        // Right Column: Animated Theme Preview
        drawThemeDiagram(718, 255, 0.88, t);
      } else if (activeScene.sceneKind === 'concept-diagram') {
        // Left: Interactive Diagram
        drawThemeDiagram(275, 265, 0.92, t);

        // Right: Synchronized Explainer Callout Card
        drawRoundedRect(ctx, 520, 76, 412, 368, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#86EFAC';
        ctx.font = '700 12.5px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('মূল ধারণা ও প্রক্রিয়া বিশ্লেষণ', 542, 108);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 18px "Hind Siliguri", sans-serif';
        const chTitleLines = wrapCanvasText(ctx, activeChapter.title, 368, 2);
        chTitleLines.forEach((line, idx) => {
          ctx.fillText(line, 542, 138 + idx * 25);
        });

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '500 13.5px "Hind Siliguri", sans-serif';
        const capLines = wrapCanvasText(ctx, activeChapter.caption, 368, 3);
        capLines.forEach((line, idx) => {
          ctx.fillText(line, 542, 198 + idx * 22);
        });

        // Chapter sequence items
        activeScene.visualPoints.slice(0, 3).forEach((pt, idx) => {
          const py = 278 + idx * 48;
          const isLit = sceneProgress >= idx * 0.28;
          drawRoundedRect(ctx, 542, py, 368, 40, 10);
          ctx.fillStyle = isLit
            ? 'rgba(34, 197, 94, 0.16)'
            : 'rgba(255, 255, 255, 0.04)';
          ctx.fill();
          ctx.strokeStyle = isLit
            ? 'rgba(74, 222, 128, 0.45)'
            : 'rgba(255, 255, 255, 0.08)';
          ctx.stroke();

          ctx.fillStyle = isLit ? '#ECFDF5' : '#94A3B8';
          ctx.font = '500 12px "Hind Siliguri", sans-serif';
          const shortPt = wrapCanvasText(ctx, pt, 344, 1)[0] ?? pt;
          ctx.fillText(shortPt, 554, py + 24);
        });
      } else if (activeScene.sceneKind === 'key-breakdown') {
        ctx.fillStyle = '#86EFAC';
        ctx.font = '600 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(activeScene.subtitle, 36, 88);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 22px "Hind Siliguri", sans-serif';
        ctx.fillText(activeScene.headline, 36, 118);

        const points = activeScene.visualPoints.slice(0, 3);
        points.forEach((point, idx) => {
          const cy = 142 + idx * 80;
          const isActiveStep =
            sceneProgress >= idx * 0.25 &&
            sceneProgress < (idx + 1) * 0.34;
          const isRevealed = sceneProgress >= idx * 0.22 || !isPlaying;

          drawRoundedRect(ctx, 36, cy, 888, 68, 14);
          ctx.fillStyle = isActiveStep
            ? 'rgba(21, 128, 61, 0.35)'
            : isRevealed
              ? 'rgba(15, 23, 42, 0.82)'
              : 'rgba(15, 23, 42, 0.45)';
          ctx.fill();
          ctx.strokeStyle = isActiveStep
            ? '#4ADE80'
            : isRevealed
              ? 'rgba(255,255,255,0.16)'
              : 'rgba(255,255,255,0.06)';
          ctx.lineWidth = isActiveStep ? 2 : 1;
          ctx.stroke();

          // Number Circle
          ctx.fillStyle = isActiveStep ? '#22C55E' : '#1E3A2A';
          ctx.beginPath();
          ctx.arc(70, cy + 34, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`0${idx + 1}`, 70, cy + 39);

          ctx.fillStyle = isRevealed ? '#F8FAFC' : '#94A3B8';
          ctx.font = '500 14px "Hind Siliguri", sans-serif';
          ctx.textAlign = 'left';
          const ptLines = wrapCanvasText(ctx, point, 785, 2);
          ptLines.forEach((ln, li) => {
            ctx.fillText(ln, 102, cy + 28 + li * 21);
          });
        });

        // Formula / Metric Banner at bottom
        if (activeScene.highlightMetric) {
          drawRoundedRect(ctx, 36, 392, 888, 72, 14);
          ctx.fillStyle = 'rgba(20, 83, 45, 0.72)';
          ctx.fill();
          ctx.strokeStyle = '#4ADE80';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#86EFAC';
          ctx.font = '700 12px "Hind Siliguri", sans-serif';
          ctx.fillText(activeScene.highlightMetric.label, 54, 415);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 14px "JetBrains Mono", monospace';
          const exprLine =
            wrapCanvasText(ctx, activeScene.highlightMetric.expression, 850, 1)[0] ??
            activeScene.highlightMetric.expression;
          ctx.fillText(exprLine, 54, 442);
        }
      } else {
        // Scene 4: Classroom Application & Action Checklist Blueprint
        ctx.fillStyle = '#86EFAC';
        ctx.font = '600 13px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('শ্রেণিকক্ষে সরাসরি প্রয়োগ পরিকল্পনা', 36, 88);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 22px "Hind Siliguri", sans-serif';
        ctx.fillText(activeScene.headline, 36, 118);

        const snap = activeScene.classroomSnapshot ?? lesson.material.classroomActivity;

        // 3 Classroom Info Cards
        const cards = [
          { label: 'উপযোগী শ্রেণি', val: snap.gradeLevel, x: 36, w: 268 },
          { label: 'পিরিয়ড সময়কাল', val: snap.duration, x: 320, w: 220 },
          { label: 'প্রত্যাশিত শিখনফল', val: snap.objective, x: 556, w: 368 }
        ];
        cards.forEach((c) => {
          drawRoundedRect(ctx, c.x, 140, c.w, 108, 14);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#86EFAC';
          ctx.font = '700 12px "Hind Siliguri", sans-serif';
          ctx.fillText(c.label, c.x + 16, 166);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '500 13px "Hind Siliguri", sans-serif';
          const valLines = wrapCanvasText(ctx, c.val, c.w - 32, 3);
          valLines.forEach((ln, li) => {
            ctx.fillText(ln, c.x + 16, 192 + li * 20);
          });
        });

        // Animated Action Checklist
        drawRoundedRect(ctx, 36, 266, 888, 194, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.fillStyle = '#4ADE80';
        ctx.font = '700 13px "Hind Siliguri", sans-serif';
        ctx.fillText('আজকের ক্লাস শেষে করণীয় চেকলিস্ট', 56, 296);

        activeScene.visualPoints.slice(0, 3).forEach((item, idx) => {
          const iy = 316 + idx * 45;
          const isChecked = sceneProgress >= (idx + 0.3) * 0.3 || !isPlaying;

          drawRoundedRect(ctx, 56, iy, 22, 22, 6);
          ctx.fillStyle = isChecked ? '#22C55E' : 'rgba(255,255,255,0.08)';
          ctx.fill();
          ctx.strokeStyle = isChecked ? '#4ADE80' : '#64748B';
          ctx.stroke();

          if (isChecked) {
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '700 13px sans-serif';
            ctx.fillText('✓', 61.5, iy + 16);
          }

          ctx.fillStyle = isChecked ? '#ECFDF5' : '#CBD5E1';
          ctx.font = '500 13.5px "Hind Siliguri", sans-serif';
          const itemLine = wrapCanvasText(ctx, item, 800, 1)[0] ?? item;
          ctx.fillText(itemLine, 92, iy + 16);
        });
      }

      // Scene thin progress indicator bar at very bottom of canvas
      const overallPct = Math.min(1, currentTime / Math.max(1, lesson.durationSec));
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, LOGICAL_H - 4, LOGICAL_W, 4);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, LOGICAL_H - 4, LOGICAL_W * overallPct, 4);

      if (isPlaying && !prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [
    isPlaying,
    isMuted,
    isAudioLoading,
    currentTime,
    playbackRate,
    lesson,
    activeChapter,
    activeScene
  ]);

  const progressPct = Math.min(100, (currentTime / lesson.durationSec) * 100);
  const allCheckpointsAnswered = checkpoints.every((cp) =>
    answeredCheckpointIds.includes(cp.id)
  );
  const firstPendingCheckpoint = checkpoints.find(
    (cp) => !answeredCheckpointIds.includes(cp.id)
  );
  const effectiveMaxSeekSec =
    isCompleted && allCheckpointsAnswered
      ? lesson.durationSec
      : firstPendingCheckpoint
        ? Math.min(maxWatchedSec, firstPendingCheckpoint.triggerSec)
        : maxWatchedSec;
  const canMarkLessonComplete =
    isCompleted ||
    (allCheckpointsAnswered &&
      maxWatchedSec >= Math.floor(lesson.durationSec * 0.92));

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageWrapperRef.current) {
        await stageWrapperRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen unavailable in restricted iframe
    }
  };

  const jumpToTime = (sec: number, autoPlay = true) => {
    if (activeCheckpoint) {
      setSeekBlockedHint(
        'পপ-আপ কুইজের সঠিক উত্তর না দেওয়া পর্যন্ত ভিডিওর পরের অংশে যাওয়া যাবে না।'
      );
      return;
    }

    if (sec > effectiveMaxSeekSec + 0.5) {
      setSeekBlockedHint(
        'ভিডিও টেনে (Skip করে) দেখা যাবে না — সম্পূর্ণ দেখে ও পপ-আপ কুইজের উত্তর দিয়ে পরের অংশে যান।'
      );
      return;
    }

    if (autoPlay) {
      unlockAudioPlayback();
    }
    setSeekBlockedHint(null);
    stopAllAudio();
    currentTimeRef.current = sec;
    setCurrentTime(sec);
    if (autoPlay) setIsPlaying(true);
  };

  const handleResumeAfterCheckpoint = () => {
    if (!activeCheckpoint || !checkpointSolved) return;
    unlockAudioPlayback();
    const resumeSec = Math.min(
      lesson.durationSec,
      activeCheckpoint.triggerSec + 0.5
    );
    resetVoiceAnswerUi();
    setActiveCheckpoint(null);
    setCheckpointSelectedIdx(null);
    setCheckpointSolved(false);
    setSeekBlockedHint(null);
    currentTimeRef.current = resumeSec;
    setCurrentTime(resumeSec);
    setMaxWatchedSec((prev) => {
      const next = Math.max(prev, resumeSec);
      maxWatchedSecRef.current = next;
      return next;
    });
    setIsPlaying(true);
  };

  const submitVoiceAudioForValidation = async (
    audioBlob: Blob,
    mimeType: string,
    checkpoint: InVideoCheckpointQuiz
  ) => {
    setVoiceRecordingState('validating');
    setVoiceError(null);
    try {
      const audioBase64 = await blobToBase64(audioBlob);
      const response = await fetch(resolveApiUrl('/api/quiz/voice-answer'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          question: checkpoint.question,
          options: checkpoint.options,
          correctIndex: checkpoint.correctIndex,
          explanation: checkpoint.explanation
        })
      });

      const contentType = response.headers.get('content-type') || '';
      const payload = contentType.includes('application/json')
        ? ((await response.json()) as {
            transcript?: string;
            isCorrect?: boolean;
            matchedOptionIndex?: number;
            feedbackBn?: string;
            error?: string;
          })
        : null;

      if (!response.ok || !payload) {
        throw new Error(
          payload?.error || 'AI দিয়ে ভয়েস উত্তর যাচাই করা যায়নি।'
        );
      }

      if (payload.transcript) {
        setVoiceTranscript(payload.transcript);
      }
      if (payload.feedbackBn) {
        setVoiceFeedback(payload.feedbackBn);
      }

      if (
        typeof payload.matchedOptionIndex === 'number' &&
        payload.matchedOptionIndex >= 0 &&
        payload.matchedOptionIndex < checkpoint.options.length
      ) {
        setCheckpointSelectedIdx(payload.matchedOptionIndex);
      }

      if (payload.isCorrect) {
        markCheckpointSolved(checkpoint.id);
      } else {
        setCheckpointSolved(false);
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error && err.message
          ? err.message
          : 'ভয়েস উত্তর যাচাই করার সময় সমস্যা হয়েছে।'
      );
    } finally {
      setVoiceRecordingState('idle');
      setRecordingSeconds(0);
    }
  };

  const handleStopVoiceRecording = () => {
    stopMicrophoneCapture(false);
  };

  const handleStartVoiceRecording = async () => {
    if (
      !activeCheckpoint ||
      checkpointSolved ||
      voiceRecordingState !== 'idle'
    ) {
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(
        'এই ব্রাউজারে মাইক্রোফোন রেকর্ডিং সমর্থিত নয়—অনুগ্রহ করে ওপরের বিকল্প থেকে উত্তর নির্বাচন করুন।'
      );
      return;
    }

    stopAllAudio();
    setVoiceError(null);
    setVoiceFeedback(null);
    setVoiceTranscript(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const candidateMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg'
      ];
      const supportedMimeType = candidateMimeTypes.find((type) =>
        typeof MediaRecorder.isTypeSupported === 'function'
          ? MediaRecorder.isTypeSupported(type)
          : false
      );

      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recordedChunksRef.current = [];
      recordingCancelledRef.current = false;

      const checkpointSnapshot = activeCheckpoint;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }

        if (recordingCancelledRef.current) {
          setVoiceRecordingState('idle');
          setRecordingSeconds(0);
          return;
        }

        const resolvedMime =
          recorder.mimeType || supportedMimeType || 'audio/webm';
        const audioBlob = new Blob(recordedChunksRef.current, {
          type: resolvedMime
        });

        if (audioBlob.size < 400) {
          setVoiceRecordingState('idle');
          setRecordingSeconds(0);
          setVoiceError(
            'স্পষ্ট কোনো ভয়েস রেকর্ড হয়নি। অনুগ্রহ করে মাইক্রোফোনের কাছে গিয়ে আবার উত্তর বলুন।'
          );
          return;
        }

        void submitVoiceAudioForValidation(
          audioBlob,
          resolvedMime,
          checkpointSnapshot
        );
      };

      recorder.start(250);
      setVoiceRecordingState('recording');
      setRecordingSeconds(0);

      let elapsed = 0;
      recordingTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_VOICE_ANSWER_SECONDS) {
          stopMicrophoneCapture(false);
        }
      }, 1000);
    } catch {
      stopMicrophoneCapture(true);
      setVoiceError(
        'মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন অনুমতি দিন অথবা বিকল্পে ক্লিক করে উত্তর দিন।'
      );
    }
  };

  return (
    <div
      ref={stageWrapperRef}
      className="glass-surface rounded-2xl overflow-hidden"
    >
      {/* 16:9 Explainer Video Stage */}
      <div className="relative aspect-video bg-[#0B1F15] select-none">
        <canvas
          ref={canvasRef}
          className="w-full h-full block object-cover"
          aria-label={`${lesson.title} — এক্সপ্লেইনার ভিডিও লেসন`}
        />

        {/* Center Play Overlay when paused (hidden while checkpoint quiz is open) */}
        {!isPlaying && !activeCheckpoint && (
          <button
            type="button"
            onClick={() => {
              unlockAudioPlayback();
              if (currentTime >= lesson.durationSec) {
                currentTimeRef.current = 0;
                setCurrentTime(0);
              }
              setSeekBlockedHint(null);
              setIsPlaying(true);
            }}
            aria-label="এক্সপ্লেইনার ভিডিও চালু করুন"
            className="absolute inset-0 flex flex-col items-center justify-center bg-black/25 hover:bg-black/35 transition-colors cursor-pointer group"
          >
            <span className="w-16 h-16 rounded-full btn-3d-emerald flex items-center justify-center group-hover:scale-105 transition-transform">
              <Play className="w-7 h-7 ml-1" fill="currentColor" />
            </span>
            <span className="mt-3 text-sm font-medium text-white bg-black/65 backdrop-blur-md border border-white/20 px-4 py-1.5 rounded-xl">
              {currentTime > 0 && currentTime < lesson.durationSec
                ? 'এক্সপ্লেইনার ভিডিও পুনরায় চালু করুন'
                : 'বাংলা ভয়েসসহ এক্সপ্লেইনার চালু করুন'}
            </span>
          </button>
        )}

        {/* Audio Loading Indicator during initial synthesis */}
        {isPlaying && !isMuted && isAudioLoading && !activeCheckpoint && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs px-3.5 py-1.5 rounded-xl">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4ADE80]" />
            <span>বাংলা ভয়েস অডিও তৈরি হচ্ছে…</span>
          </div>
        )}

        {/* Measured Phrase-Synced Captions Scrim */}
        {showCaptions && !activeCheckpoint && (
          <div className="absolute bottom-3 inset-x-4 flex justify-center pointer-events-none">
            <div className="max-w-3xl bg-black/82 backdrop-blur-md border border-white/15 text-white text-xs sm:text-sm px-4 py-2 rounded-xl text-center leading-relaxed line-clamp-2">
              {activeCaptionText}
            </div>
          </div>
        )}

        {/* Mandatory In-Video Pop-up Quiz Checkpoint Overlay */}
        {activeCheckpoint && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="in-video-quiz-title"
            className="absolute inset-0 z-30 bg-[#07150E]/92 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center overflow-y-auto"
          >
            <div className="w-full max-w-2xl bg-white/95 rounded-2xl p-4 sm:p-6 shadow-2xl border border-white space-y-3.5 text-[#132219]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeCheckpoint.badgeLabel}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#B45309] bg-[#FEF3C7] px-2.5 py-1 rounded-lg">
                  ভিডিওর পরের অংশে যেতে সঠিক উত্তর দিন
                </span>
              </div>

              <h3
                id="in-video-quiz-title"
                className="text-sm sm:text-base font-bold text-[#132219] leading-snug"
              >
                {activeCheckpoint.question}
              </h3>

              <div className="grid grid-cols-1 gap-2">
                {activeCheckpoint.options.map((opt, idx) => {
                  const isSelected = checkpointSelectedIdx === idx;
                  const isRightOpt = activeCheckpoint.correctIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={
                        checkpointSolved || voiceRecordingState !== 'idle'
                      }
                      onClick={() => {
                        setCheckpointSelectedIdx(idx);
                        setVoiceError(null);
                        setVoiceFeedback(null);
                        if (isRightOpt) {
                          markCheckpointSolved(activeCheckpoint.id);
                        }
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm transition-all flex items-start gap-2 cursor-pointer disabled:cursor-default ${
                        isSelected
                          ? isRightOpt
                            ? 'bg-[#DCFCE7] border border-[#15803D] text-[#14532D] font-semibold'
                            : 'bg-[#FEF2F2] border border-[#DC2626] text-[#991B1B]'
                          : 'bg-[#F3F7F4] hover:bg-[#E7F0EA] border border-[#D4E2D8] text-[#132219]'
                      }`}
                    >
                      <span className="font-mono font-bold text-[#15803D] shrink-0">
                        {toBengaliDigits(idx + 1)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Microphone Voice Answer Option + AI Audio-to-Text Validation */}
              <div className="p-3 rounded-xl bg-[#F4F9F5] border border-[#D4E2D8] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#132219] flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>অথবা মাইক্রোফোনে মুখে বলে উত্তর দিন</span>
                    </div>
                    <p className="text-[11px] text-[#3F5247]">
                      বিকল্প নম্বর (যেমন &ldquo;১ নম্বর&rdquo;) বলুন অথবা আপনার ভাষায় সঠিক ধারণাটি বুঝিয়ে বলুন — AI যাচাই করবে।
                    </p>
                  </div>

                  {!checkpointSolved && (
                    <div className="flex items-center gap-2 shrink-0">
                      {voiceRecordingState === 'recording' ? (
                        <button
                          type="button"
                          onClick={handleStopVoiceRecording}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>
                            থামুন ও যাচাই করুন (
                            <span className="font-mono tabular-nums">
                              {toBengaliDigits(recordingSeconds)}/
                              {toBengaliDigits(MAX_VOICE_ANSWER_SECONDS)} সে.
                            </span>
                            )
                          </span>
                        </button>
                      ) : voiceRecordingState === 'validating' ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#E7F0EA] text-[#15803D] rounded-xl whitespace-nowrap shrink-0">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>AI ভয়েস যাচাই চলছে…</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartVoiceRecording}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#15803D] hover:bg-[#166534] text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>
                            {voiceTranscript
                              ? 'আবার ভয়েসে বলুন'
                              : 'ভয়েসে উত্তর দিন'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {voiceRecordingState === 'recording' && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] animate-pulse shrink-0" />
                    <span>
                      মাইক্রোফোন চালু আছে — এখনই স্পষ্ট স্বরে আপনার উত্তর বলুন, তারপর &ldquo;থামুন ও যাচাই করুন&rdquo; চাপুন।
                    </span>
                  </div>
                )}

                {voiceTranscript && (
                  <div className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D8] text-xs text-[#132219]">
                    <span className="font-semibold text-[#3F5247]">
                      আপনার ভয়েস থেকে পাওয়া টেক্সট:{' '}
                    </span>
                    <span className="font-medium">&ldquo;{voiceTranscript}&rdquo;</span>
                  </div>
                )}

                {voiceFeedback && !checkpointSolved && (
                  <div className="px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                    <span>
                      <strong>AI মূল্যায়ন: </strong>
                      {voiceFeedback}
                    </span>
                  </div>
                )}

                {voiceError && (
                  <div className="px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{voiceError}</span>
                  </div>
                )}
              </div>

              {checkpointSelectedIdx !== null &&
                !checkpointSolved &&
                !voiceFeedback && (
                  <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                    সঠিক নয় — ভিডিওর এই অংশে আলোচিত মূল ধারণাটি ভেবে অন্য বিকল্পটি নির্বাচন করুন অথবা ভয়েসে ব্যাখ্যা বলুন।
                  </div>
                )}

              {checkpointSolved && (
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs text-[#14532D] space-y-2.5">
                  {voiceFeedback && (
                    <div className="flex items-start gap-1.5 text-[#15803D] font-medium">
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong>AI ভয়েস মূল্যায়ন: </strong>
                        {voiceFeedback}
                      </span>
                    </div>
                  )}
                  <div>
                    <strong>সঠিক উত্তর! </strong>
                    {activeCheckpoint.explanation}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleResumeAfterCheckpoint}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>ভিডিওর পরের অংশ চালিয়ে যান</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Player Controls Bar */}
      <div className="p-4 border-t border-white/75 bg-white/60 backdrop-blur-md space-y-3">
        {/* Scrubber with No-Forward-Seek Track & Quiz Checkpoint Markers */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-[#3F5247] w-11 shrink-0">
              {formatTimeBn(currentTime)}
            </span>
            <div className="relative flex-1 flex items-center h-6">
              {/* Visual watched vs locked track background */}
              <div className="absolute inset-x-0 h-2 rounded-full bg-black/10 overflow-hidden pointer-events-none">
                <div
                  className="h-full bg-[#86EFAC]/80"
                  style={{
                    width: `${Math.min(
                      100,
                      (effectiveMaxSeekSec / Math.max(1, lesson.durationSec)) * 100
                    )}%`
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={lesson.durationSec}
                step={1}
                value={Math.floor(currentTime)}
                onChange={(e) => jumpToTime(Number(e.target.value), isPlaying)}
                aria-label="এক্সপ্লেইনার ভিডিও টাইমলাইন (সামনে টানা নিষিদ্ধ)"
                className="relative z-10 w-full accent-[#15803D] cursor-pointer h-2 bg-transparent"
              />
              {/* Checkpoint Pop-up Quiz Markers on Timeline */}
              {checkpoints.map((cp) => {
                const answered = answeredCheckpointIds.includes(cp.id);
                const leftPct = Math.min(
                  96,
                  Math.max(4, (cp.triggerSec / Math.max(1, lesson.durationSec)) * 100)
                );
                return (
                  <span
                    key={cp.id}
                    title={`${cp.badgeLabel} (${answered ? 'সম্পন্ন' : formatTimeBn(cp.triggerSec)})`}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-20 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm pointer-events-none ${
                      answered ? 'bg-[#15803D]' : 'bg-[#F59E0B]'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-xs font-mono tabular-nums text-[#3F5247] w-11 text-right shrink-0">
              {lesson.durationLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3F5247]">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-[#B45309] shrink-0" />
              <span>
                ভিডিও সামনে টেনে দেখা বন্ধ · পপ-আপ কুইজ সম্পন্ন:{' '}
                <strong className="font-mono tabular-nums text-[#15803D]">
                  {toBengaliDigits(answeredCheckpointIds.length)}/
                  {toBengaliDigits(checkpoints.length)}
                </strong>
              </span>
            </span>
            <span className="font-mono tabular-nums">
              সর্বোচ্চ দেখা হয়েছে: {formatTimeBn(effectiveMaxSeekSec)}
            </span>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(activeCheckpoint)}
              onClick={() => {
                if (activeCheckpoint) return;
                if (!isPlaying) {
                  unlockAudioPlayback();
                  if (currentTime >= lesson.durationSec) {
                    currentTimeRef.current = 0;
                    setCurrentTime(0);
                  }
                }
                setSeekBlockedHint(null);
                setIsPlaying((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-3d-emerald disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>বিরতি</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>চালু করুন</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={Boolean(activeCheckpoint)}
              onClick={() => jumpToTime(0, true)}
              aria-label="শুরু থেকে দেখুন"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl btn-3d-glass text-[#3F5247] hover:text-[#132219] disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isMuted) unlockAudioPlayback();
                setIsMuted((m) => !m);
              }}
              aria-label={isMuted ? 'বাংলা ভয়েস চালু করুন' : 'বাংলা ভয়েস বন্ধ করুন'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                !isMuted
                  ? 'btn-3d-glass ring-1 ring-[#15803D]/40 text-[#15803D]'
                  : 'btn-3d-glass text-[#3F5247] hover:text-[#132219]'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : isAudioLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {isMuted
                  ? 'মিউট'
                  : isAudioLoading
                    ? 'ভয়েস লোড হচ্ছে'
                    : isSpeaking
                      ? 'বাংলা পাঠ চলছে'
                      : 'বাংলা ভয়েস'}
              </span>
            </button>

            <select
              value={voiceName}
              onChange={(e) => {
                const nextVoice = e.target.value as TtsVoiceName;
                setVoiceName(nextVoice);
                saveTtsVoicePreference(nextVoice);
                setTtsError(null);
                setVoiceNotice(null);
              }}
              aria-label="বাংলা ন্যারেশন কণ্ঠ নির্বাচন"
              className="px-2.5 py-2 text-xs font-semibold rounded-xl btn-3d-glass text-[#3F5247] min-h-[40px] cursor-pointer"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleSaveCurrentLessonVoiceOffline()}
              disabled={isPrefetchingLesson}
              title="অফলাইনে ইন্টারনেট ছাড়া শোনার জন্য এই লেসনের বাংলা ভয়েস ডিভাইসে সেভ করুন"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer disabled:opacity-70 ${
                cachedScenesCount >= scenes.length && scenes.length > 0
                  ? 'btn-3d-glass ring-1 ring-[#15803D]/40 text-[#15803D]'
                  : 'btn-3d-glass text-[#3F5247] hover:text-[#132219]'
              }`}
            >
              {isPrefetchingLesson ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#15803D]" />
                  <span>
                    সেভ হচ্ছে ({toBengaliDigits(prefetchProgress?.done ?? 0)}/
                    {toBengaliDigits(prefetchProgress?.total ?? scenes.length)})
                  </span>
                </>
              ) : cachedScenesCount >= scenes.length && scenes.length > 0 ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>অফলাইন ভয়েস প্রস্তুত</span>
                </>
              ) : (
                <>
                  <HardDriveDownload className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>অফলাইনে ভয়েস সেভ</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              aria-pressed={showCaptions}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                showCaptions
                  ? 'btn-3d-glass ring-1 ring-[#15803D]/50 text-[#15803D]'
                  : 'btn-3d-glass text-[#3F5247] hover:text-[#132219]'
              }`}
            >
              <Captions className="w-4 h-4" />
              <span>সাবটাইটেল</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTranscript((s) => !s)}
              aria-pressed={showTranscript}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                showTranscript
                  ? 'btn-3d-glass ring-1 ring-[#15803D]/50 text-[#15803D]'
                  : 'btn-3d-glass text-[#3F5247] hover:text-[#132219]'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>স্ক্রিপ্ট</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : 1))
              }
              className="px-3 py-2 text-xs font-mono font-semibold rounded-xl btn-3d-glass text-[#3F5247] hover:text-[#132219] whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              {toBengaliDigits(playbackRate)}x
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'পূর্ণ স্ক্রিন বন্ধ করুন' : 'পূর্ণ স্ক্রিনে দেখুন'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl btn-3d-glass text-[#3F5247] hover:text-[#132219] cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={!canMarkLessonComplete}
            title={
              canMarkLessonComplete
                ? undefined
                : 'ভিডিও সম্পূর্ণ দেখুন ও ২টি পপ-আপ কুইজের উত্তর দিন'
            }
            onClick={() => {
              if (!canMarkLessonComplete) return;
              onToggleComplete();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 min-h-[40px] ${
              isCompleted
                ? 'btn-3d-glass ring-1 ring-[#15803D]/50 text-[#15803D] cursor-pointer'
                : canMarkLessonComplete
                  ? 'btn-3d-emerald cursor-pointer'
                  : 'btn-3d-glass text-[#3F5247] opacity-60 cursor-not-allowed'
            }`}
          >
            {canMarkLessonComplete ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4 text-[#B45309]" />
            )}
            <span>
              {isCompleted
                ? 'পাঠ সম্পন্ন হয়েছে'
                : canMarkLessonComplete
                  ? 'পাঠ সম্পন্ন চিহ্নিত করুন'
                  : 'ভিডিও ও ২টি কুইজ সম্পন্ন করুন'}
            </span>
          </button>
        </div>

        {/* Seek-Block Warning Banner */}
        {seekBlockedHint && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            <div className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
              <span>{seekBlockedHint}</span>
            </div>
            <button
              type="button"
              onClick={() => setSeekBlockedHint(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              বুঝেছি
            </button>
          </div>
        )}

        {/* Next Module Unlock Callout when lesson is completed */}
        {isCompleted && onGoToNextLesson && nextLessonTitle && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs sm:text-sm text-[#14532D]">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>
                মডিউল সম্পন্ন হয়েছে — পরবর্তী মডিউল <strong>“{nextLessonTitle}”</strong> আনলক হয়েছে!
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToNextLesson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>পরবর্তী মডিউলে যান</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Autoplay Tap-to-Unlock Prompt (for strict browser profiles) */}
        {needsAudioTap && !isMuted && isPlaying && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs text-[#14532D]">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 shrink-0 text-[#15803D]" />
              <span>
                এই ব্রাউজারে বাংলা ভয়েস শুনতে নিচের বোতামে এক বার ক্লিক করুন।
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                unlockAudioPlayback();
                const audio = audioRef.current;
                if (audio && audio.src && audio.src !== SILENT_WAV_DATA_URI) {
                  try {
                    await audio.play();
                    audioUnlockedRef.current = true;
                    setNeedsAudioTap(false);
                    setVoiceNotice(null);
                    setAudioSyncedSceneId(activeScene.id);
                    setIsSpeaking(true);
                    return;
                  } catch {
                    // Fallback to full retry below
                  }
                }
                setNeedsAudioTap(false);
                setVoiceNotice(null);
                setAudioRetryNonce((n) => n + 1);
              }}
              className="px-3 py-1.5 rounded-lg btn-3d-emerald font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              ভয়েস চালু করুন
            </button>
          </div>
        )}

        {/* Non-blocking Voice Fallback / Offline Status Banner */}
        {(voiceNotice || ttsError) && !isMuted && !needsAudioTap && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/90 border border-amber-200 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              {typeof navigator !== 'undefined' && navigator.onLine === false ? (
                <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
              )}
              <span>{voiceNotice || ttsError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                const cacheKey = `${voiceName}::${activeScene.id}::${activeScene.narrationText}`;
                const oldUrl = audioUrlCacheRef.current.get(cacheKey);
                if (oldUrl) {
                  audioUrlCacheRef.current.delete(cacheKey);
                  URL.revokeObjectURL(oldUrl);
                }
                autoRetryDoneScenesRef.current.delete(
                  `${lesson.id}::${voiceName}::${activeScene.id}`
                );
                void invalidateCachedTtsBlob(
                  voiceName,
                  activeScene.narrationText
                ).finally(() => {
                  setTtsError(null);
                  setVoiceNotice(null);
                  setAudioRetryNonce((n) => n + 1);
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>পুনরায় চেষ্টা</span>
            </button>
          </div>
        )}

        {/* Storyboard Explainer Scenes Strip */}
        <div className="pt-2 border-t border-white/75 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#3F5247] mr-1">
            এক্সপ্লেইনার দৃশ্য:
          </span>
          {scenes.map((scene) => {
            const isCurrent = activeScene.id === scene.id;
            const isSceneLocked = scene.startSec > effectiveMaxSeekSec + 0.5;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => jumpToTime(scene.startSec, true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'bg-white/95 text-[#15803D] font-semibold shadow-xs border border-[#15803D]/30 cursor-pointer'
                    : isSceneLocked
                      ? 'glass-well text-[#3F5247]/65 opacity-75 cursor-not-allowed'
                      : 'glass-well text-[#3F5247] hover:text-[#132219] hover:bg-white/75 cursor-pointer'
                }`}
              >
                {isSceneLocked && (
                  <Lock className="w-3 h-3 text-[#B45309] shrink-0" />
                )}
                <span className="font-mono tabular-nums mr-1">
                  {formatTimeBn(scene.startSec)}
                </span>
                {scene.badgeLabel.split('·')[1]?.trim() ?? scene.badgeLabel}
              </button>
            );
          })}
          <span className="ml-auto text-xs font-mono tabular-nums text-[#3F5247]">
            {toBengaliDigits(Math.round(progressPct))}% দেখা হয়েছে
          </span>
        </div>

        {/* Optional Collapsible Full Explainer Script & Scene Breakdown */}
        {showTranscript && (
          <div className="pt-3 border-t border-white/75 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#3F5247]">
              <span className="font-semibold text-[#132219]">
                পূর্ণাঙ্গ এক্সপ্লেইনার ভিডিও স্টোরিবোর্ড ও ন্যারেশন স্ক্রিপ্ট
              </span>
              <span className="font-mono tabular-nums">
                {toBengaliDigits(scenes.length)}টি দৃশ্য · {lesson.durationLabel}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {scenes.map((scene) => {
                const isCurrent = activeScene.id === scene.id;
                const isSceneLocked = scene.startSec > effectiveMaxSeekSec + 0.5;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => jumpToTime(scene.startSec, true)}
                    className={`text-left p-3.5 rounded-xl transition-all space-y-1.5 ${
                      isCurrent
                        ? 'bg-white/90 ring-1 ring-[#15803D]/40 cursor-pointer'
                        : isSceneLocked
                          ? 'glass-well opacity-75 cursor-not-allowed'
                          : 'glass-well hover:bg-white/75 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#15803D] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        {isSceneLocked && (
                          <Lock className="w-3 h-3 text-[#B45309] shrink-0" />
                        )}
                        <span>{scene.badgeLabel}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#3F5247]">
                        {formatTimeBn(scene.startSec)} – {formatTimeBn(scene.endSec)}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-[#132219]">
                      {scene.headline}
                    </div>
                    <p className="text-xs text-[#3F5247] leading-relaxed">
                      {scene.narrationText}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
