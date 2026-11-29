import { Course, Lesson } from '../types/lms';
import { buildLessonExplainerScenes } from './explainerEngine';
import {
  getCanonicalTtsAudioUrl,
  getSavedTtsVoicePreference
} from './ttsCache';

export interface SwAudioPrecacheItem {
  url: string;
  text: string;
  voiceName: string;
  lessonId: string;
  courseId: string;
  sceneId: string;
  priority: 'high' | 'normal' | 'background';
}

export interface SwAudioPrecacheProgress {
  type: 'AUDIO_PRECACHE_PROGRESS';
  active: boolean;
  mode: 'auto' | 'manual';
  done: number;
  total: number;
  cached: number;
  failed: number;
  lastLessonId?: string;
}

interface NetworkInfoLike {
  saveData?: boolean;
  effectiveType?: string;
}

function isLowBandwidthSaveData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInfoLike })
    .connection;
  if (!conn) return false;
  return Boolean(conn.saveData || conn.effectiveType === 'slow-2g');
}

export function buildLessonPrecacheItems(
  lesson: Lesson,
  course: Course | undefined,
  voiceName: string,
  priority: SwAudioPrecacheItem['priority'] = 'high'
): SwAudioPrecacheItem[] {
  const scenes = buildLessonExplainerScenes(lesson, course);
  return scenes.map((scene) => ({
    url: getCanonicalTtsAudioUrl(voiceName, scene.narrationText),
    text: scene.narrationText,
    voiceName,
    lessonId: lesson.id,
    courseId: course?.id ?? 'unknown',
    sceneId: scene.id,
    priority
  }));
}

export function buildCatalogPrecacheItems(
  courses: Course[],
  voiceName: string
): SwAudioPrecacheItem[] {
  const normalItems: SwAudioPrecacheItem[] = [];
  const backgroundItems: SwAudioPrecacheItem[] = [];

  for (const course of courses) {
    course.lessons.forEach((lesson, lessonIdx) => {
      const priority: SwAudioPrecacheItem['priority'] =
        lessonIdx === 0 ? 'normal' : 'background';
      const items = buildLessonPrecacheItems(lesson, course, voiceName, priority);
      if (priority === 'normal') {
        normalItems.push(...items);
      } else {
        backgroundItems.push(...items);
      }
    });
  }

  return [...normalItems, ...backgroundItems];
}

async function postToActiveServiceWorker(message: unknown): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const controller = navigator.serviceWorker.controller;
    if (controller) {
      controller.postMessage(message);
      return true;
    }
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000))
    ]);
    const activeWorker = registration?.active ?? registration?.waiting ?? null;
    if (!activeWorker) return false;
    activeWorker.postMessage(message);
    return true;
  } catch {
    return false;
  }
}

let proactiveScheduled = false;

export function scheduleProactiveAudioPrecache(courses: Course[]): void {
  if (proactiveScheduled || typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (isLowBandwidthSaveData()) return;

  proactiveScheduled = true;

  const start = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const voiceName = getSavedTtsVoicePreference();
    const items = buildCatalogPrecacheItems(courses, voiceName);
    if (items.length === 0) return;

    void postToActiveServiceWorker({
      type: 'PRECACHE_EXPLAINER_AUDIO',
      voiceName,
      mode: 'auto',
      items
    });
  };

  const winWithIdle = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };

  window.setTimeout(() => {
    if (typeof winWithIdle.requestIdleCallback === 'function') {
      winWithIdle.requestIdleCallback(start, { timeout: 4000 });
    } else {
      start();
    }
  }, 6000);
}

export async function triggerLessonSwAudioPrecache(
  lesson: Lesson,
  course: Course | undefined,
  voiceName: string,
  nextLesson?: Lesson
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const items = [
    ...buildLessonPrecacheItems(lesson, course, voiceName, 'high'),
    ...(nextLesson
      ? buildLessonPrecacheItems(nextLesson, course, voiceName, 'normal')
      : [])
  ];
  return postToActiveServiceWorker({
    type: 'PRECACHE_EXPLAINER_AUDIO',
    voiceName,
    mode: 'auto',
    items
  });
}

export async function triggerFullLibrarySwAudioPrecache(
  courses: Course[],
  voiceName: string
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const items = buildCatalogPrecacheItems(courses, voiceName);
  return postToActiveServiceWorker({
    type: 'PRECACHE_EXPLAINER_AUDIO',
    voiceName,
    mode: 'manual',
    items
  });
}

export async function pauseSwAutoPrecache(): Promise<void> {
  await postToActiveServiceWorker({ type: 'PAUSE_AUDIO_PRECACHE' });
}

export async function resumeSwAutoPrecache(): Promise<void> {
  await postToActiveServiceWorker({ type: 'RESUME_AUDIO_PRECACHE' });
}

export async function abortSwAudioPrecache(): Promise<void> {
  await postToActiveServiceWorker({ type: 'ABORT_AUDIO_PRECACHE' });
}

export function subscribeSwAudioPrecacheProgress(
  onProgress: (progress: SwAudioPrecacheProgress) => void
): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  const handler = (event: MessageEvent) => {
    const data = event.data as SwAudioPrecacheProgress | undefined;
    if (data && data.type === 'AUDIO_PRECACHE_PROGRESS') {
      onProgress(data);
    }
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => {
    navigator.serviceWorker.removeEventListener('message', handler);
  };
}
