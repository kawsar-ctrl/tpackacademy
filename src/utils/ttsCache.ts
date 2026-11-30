import { Course, ExplainerScene, Lesson } from '../types/lms';
import { buildLessonExplainerScenes } from './explainerEngine';

const DB_NAME = 'tpack-academy-tts-audio-v1';
const DB_VERSION = 1;
const STORE_NAME = 'sceneAudio';
const VOICE_PREF_STORAGE_KEY = 'tpack-tts-voice-v1';
export const EXPLAINER_AUDIO_CACHE_NAME = 'tpack-explainer-audio-v1';

const MAX_CACHED_SCENES = 500;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB safe browser quota cap
const DEFAULT_FETCH_TIMEOUT_MS = 35000;

export type TtsVoiceName = 'Kore' | 'Zephyr' | 'Puck';

export interface CachedTtsRecord {
  key: string;
  voiceName: string;
  lessonId: string;
  courseId: string;
  sceneId: string;
  sizeBytes: number;
  createdAt: number;
  lastAccessedAt: number;
  blob: Blob;
}

export class TtsFetchError extends Error {
  readonly code:
    | 'OFFLINE_NOT_CACHED'
    | 'TIMEOUT'
    | 'SERVER_UNAVAILABLE'
    | 'STATIC_FALLBACK'
    | 'ABORTED'
    | 'NETWORK';

  constructor(
    code: TtsFetchError['code'],
    message: string
  ) {
    super(message);
    this.name = 'TtsFetchError';
    this.code = code;
  }
}

export function getSavedTtsVoicePreference(): TtsVoiceName {
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_STORAGE_KEY);
    if (raw === 'Kore' || raw === 'Zephyr' || raw === 'Puck') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'Kore';
}

export function saveTtsVoicePreference(voice: TtsVoiceName): void {
  try {
    window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, voice);
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Dual 32-bit FNV-1a hash producing a compact 16-char deterministic hex digest
 * so cache keys stay short and immediately invalidate if narration text changes.
 */
export function hashTextDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function getCanonicalTtsAudioUrl(
  voiceName: string,
  narrationText: string
): string {
  const digest = hashTextDigest(narrationText.trim());
  return `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`;
}

export function buildTtsCacheKey(
  voiceName: string,
  narrationText: string
): string {
  return `${voiceName}::${hashTextDigest(narrationText.trim())}`;
}

function openTtsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('lessonId', 'lessonId', { unique: false });
        store.createIndex('lastAccessedAt', 'lastAccessedAt', {
          unique: false
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open TTS audio store.'));
  });
}

async function getBlobFromSwCache(
  voiceName: string,
  narrationText: string
): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const url = getCanonicalTtsAudioUrl(voiceName, narrationText);
    const cache = await window.caches.open(EXPLAINER_AUDIO_CACHE_NAME);
    const res = await cache.match(url);
    if (!res || !res.ok) return null;
    const blob = await res.blob();
    return blob.size > 100 ? blob : null;
  } catch {
    return null;
  }
}

async function putBlobInSwCache(
  voiceName: string,
  narrationText: string,
  blob: Blob
): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  if (!(blob instanceof Blob) || blob.size <= 100) return;
  try {
    const url = getCanonicalTtsAudioUrl(voiceName, narrationText);
    const cache = await window.caches.open(EXPLAINER_AUDIO_CACHE_NAME);
    await cache.put(
      url,
      new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': blob.type || 'audio/wav',
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      })
    );
  } catch {
    // Ignore CacheStorage quota errors
  }
}

export async function getCachedTtsBlob(
  voiceName: string,
  narrationText: string
): Promise<Blob | null> {
  // Check Service Worker CacheStorage first for instant offline/precached playback
  const swBlob = await getBlobFromSwCache(voiceName, narrationText);
  if (swBlob) {
    return swBlob;
  }

  const key = buildTtsCacheKey(voiceName, narrationText);
  try {
    const db = await openTtsDb();
    const record = await new Promise<CachedTtsRecord | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => {
          resolve((req.result as CachedTtsRecord | undefined) ?? null);
        };
        req.onerror = () =>
          reject(req.error ?? new Error('Failed to read TTS cache.'));
        tx.oncomplete = () => db.close();
        tx.onabort = () => db.close();
      }
    );

    if (!record || !(record.blob instanceof Blob) || record.blob.size < 100) {
      return null;
    }

    // Mirror into Service Worker CacheStorage and touch LRU asynchronously
    void putBlobInSwCache(voiceName, narrationText, record.blob);
    void touchRecordAccessTime(record).catch(() => {});
    return record.blob;
  } catch {
    return null;
  }
}

async function touchRecordAccessTime(record: CachedTtsRecord): Promise<void> {
  const now = Date.now();
  if (now - record.lastAccessedAt < 60_000) return;
  const db = await openTtsDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      ...record,
      lastAccessedAt: now
    });
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

async function pruneTtsCacheIfNeeded(db: IDBDatabase): Promise<void> {
  const entries = await new Promise<
    { key: string; sizeBytes: number; lastAccessedAt: number }[]
  >((resolve) => {
    const list: { key: string; sizeBytes: number; lastAccessedAt: number }[] =
      [];
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const val = cursor.value as CachedTtsRecord;
        list.push({
          key: val.key,
          sizeBytes: val.sizeBytes || val.blob?.size || 0,
          lastAccessedAt: val.lastAccessedAt || val.createdAt || 0
        });
        cursor.continue();
      } else {
        resolve(list);
      }
    };
    req.onerror = () => resolve(list);
  });

  let totalBytes = entries.reduce((sum, item) => sum + item.sizeBytes, 0);
  if (
    entries.length <= MAX_CACHED_SCENES &&
    totalBytes <= MAX_TOTAL_BYTES
  ) {
    return;
  }

  entries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  const keysToDelete: string[] = [];
  let remainingCount = entries.length;

  for (const item of entries) {
    if (
      remainingCount <= MAX_CACHED_SCENES - 20 &&
      totalBytes <= MAX_TOTAL_BYTES * 0.85
    ) {
      break;
    }
    keysToDelete.push(item.key);
    remainingCount -= 1;
    totalBytes -= item.sizeBytes;
  }

  if (keysToDelete.length === 0) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    keysToDelete.forEach((k) => store.delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function saveCachedTtsBlob(params: {
  voiceName: string;
  narrationText: string;
  lessonId: string;
  courseId: string;
  sceneId: string;
  blob: Blob;
}): Promise<void> {
  const { voiceName, narrationText, lessonId, courseId, sceneId, blob } =
    params;
  if (!(blob instanceof Blob) || blob.size < 100) return;

  const key = buildTtsCacheKey(voiceName, narrationText);
  const now = Date.now();
  const record: CachedTtsRecord = {
    key,
    voiceName,
    lessonId,
    courseId,
    sceneId,
    sizeBytes: blob.size,
    createdAt: now,
    lastAccessedAt: now,
    blob
  };

  void putBlobInSwCache(voiceName, narrationText, blob);

  try {
    const db = await openTtsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to store TTS blob.'));
    });
    await pruneTtsCacheIfNeeded(db);
    db.close();
  } catch {
    // Ignore IndexedDB quota/private-mode errors without breaking playback
  }
}

export async function getLessonCachedSceneCount(
  scenes: ExplainerScene[],
  voiceName: string
): Promise<number> {
  if (scenes.length === 0) return 0;

  const swCachedFlags = new Array<boolean>(scenes.length).fill(false);
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(EXPLAINER_AUDIO_CACHE_NAME);
      await Promise.all(
        scenes.map(async (scene, idx) => {
          const hit = await cache.match(
            getCanonicalTtsAudioUrl(voiceName, scene.narrationText)
          );
          if (hit && hit.ok) {
            swCachedFlags[idx] = true;
          }
        })
      );
    } catch {
      // Ignore CacheStorage read failures
    }
  }

  try {
    const db = await openTtsDb();
    const checks = await Promise.all(
      scenes.map((scene, idx) => {
        if (swCachedFlags[idx]) return Promise.resolve(true);
        return new Promise<boolean>((resolve) => {
          const key = buildTtsCacheKey(voiceName, scene.narrationText);
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).count(key);
          req.onsuccess = () => resolve((req.result ?? 0) > 0);
          req.onerror = () => resolve(false);
        });
      })
    );
    db.close();
    return checks.filter(Boolean).length;
  } catch {
    return swCachedFlags.filter(Boolean).length;
  }
}

export async function getTotalCachedTtsStats(
  courses?: Course[],
  voiceName?: string
): Promise<{
  sceneCount: number;
  totalBytes: number;
  cachedLessonIds: string[];
}> {
  const swUrls = new Set<string>();
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(EXPLAINER_AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      keys.forEach((req) => {
        try {
          swUrls.add(new URL(req.url).pathname);
        } catch {
          swUrls.add(req.url);
        }
      });
    } catch {
      // Ignore CacheStorage failures
    }
  }

  const lessonSet = new Set<string>();
  let idbSceneCount = 0;
  let totalBytes = 0;

  try {
    const db = await openTtsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as CachedTtsRecord;
          idbSceneCount += 1;
          totalBytes += val.sizeBytes || val.blob?.size || 0;
          if (val.lessonId) lessonSet.add(val.lessonId);
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore IDB failures
  }

  if (courses && voiceName && swUrls.size > 0) {
    for (const course of courses) {
      for (const lesson of course.lessons) {
        const scenes = buildLessonExplainerScenes(lesson, course);
        const allSwCached = scenes.every((s) =>
          swUrls.has(getCanonicalTtsAudioUrl(voiceName, s.narrationText))
        );
        if (allSwCached) {
          lessonSet.add(lesson.id);
        }
      }
    }
  }

  return {
    sceneCount: Math.max(idbSceneCount, swUrls.size),
    totalBytes,
    cachedLessonIds: Array.from(lessonSet)
  };
}

const inflightBlobRequests = new Map<string, Promise<Blob>>();

async function requestTtsFromServerWithRetry(
  narrationText: string,
  voiceName: string,
  timeoutMs: number,
  priority: 'high' | 'normal' = 'high',
  externalSignal?: AbortSignal
): Promise<Blob> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (externalSignal?.aborted) {
      throw new TtsFetchError('ABORTED', 'Request aborted');
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      // Local SW CacheStorage and IndexedDB were already checked in getCachedTtsBlob,
      // so go directly to POST /api/tts on cache misses to avoid a wasted 404 roundtrip.
      const response = await fetch('/api/tts', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-TTS-Priority': priority
        },
        body: JSON.stringify({
          text: narrationText,
          voiceName
        }),
        signal: controller.signal
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (response.ok && contentType.includes('audio/')) {
        const blob = await response.blob();
        if (blob.size > 100) {
          return blob;
        }
        throw new TtsFetchError(
          'SERVER_UNAVAILABLE',
          'অডিও ডেটা অসম্পূর্ণ এসেছে।'
        );
      }

      if (response.status === 404) {
        throw new TtsFetchError(
          'STATIC_FALLBACK',
          'এই ঠিকানায় সার্ভার টিটিএস এন্ডপয়েন্ট (/api/tts) চালু নেই — সাবটাইটেলসহ ভিডিও চলছে।'
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new TtsFetchError(
          'SERVER_UNAVAILABLE',
          'অন্য অ্যাকাউন্ট/প্রক্সির অনুমতির কারণে সার্ভার ভয়েস ব্লক হয়েছে — অনুগ্রহ করে শেয়ার্ড অ্যাপ বা মূল লিংকে পুনরায় লগইন করুন।'
        );
      }

      if (response.ok && !contentType.includes('application/json')) {
        throw new TtsFetchError(
          'STATIC_FALLBACK',
          'সার্ভার টিটিএস সাড়া না দিয়ে HTML পেজ ফিরে এসেছে — অনুগ্রহ করে অ্যাপের সার্ভার লিংক থেকে খুলুন।'
        );
      }

      let serverMsg = 'বাংলা ভয়েস তৈরি করা যায়নি।';
      if (contentType.includes('application/json')) {
        const errBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (errBody?.error) {
          serverMsg = errBody.error;
        }
      }

      // Do not retry 4xx client errors or 503 missing API key
      if (response.status >= 400 && response.status < 500) {
        throw new TtsFetchError('SERVER_UNAVAILABLE', serverMsg);
      }
      if (response.status === 503) {
        throw new TtsFetchError('SERVER_UNAVAILABLE', serverMsg);
      }

      lastError = new TtsFetchError('SERVER_UNAVAILABLE', serverMsg);
    } catch (err) {
      if (externalSignal?.aborted) {
        throw new TtsFetchError('ABORTED', 'Request aborted');
      }
      if (err instanceof TtsFetchError) {
        if (
          err.code === 'STATIC_FALLBACK' ||
          err.code === 'ABORTED' ||
          (err.code === 'SERVER_UNAVAILABLE' && attempt === 1)
        ) {
          throw err;
        }
        lastError = err;
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        lastError = new TtsFetchError(
          'TIMEOUT',
          'সার্ভার থেকে ভয়েস লোড হতে বেশি সময় লেগেছে।'
        );
      } else {
        lastError = new TtsFetchError(
          'NETWORK',
          'নেটওয়ার্ক সংযোগের কারণে সার্ভার ভয়েস লোড করা যায়নি।'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    if (attempt === 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    }
  }

  if (lastError instanceof TtsFetchError) {
    throw lastError;
  }
  throw new TtsFetchError('NETWORK', 'বাংলা ভয়েস লোড করা যায়নি।');
}

export async function fetchSceneTtsAudioBlob(params: {
  scene: ExplainerScene;
  voiceName: string;
  lessonId: string;
  courseId: string;
  timeoutMs?: number;
  priority?: 'high' | 'normal';
  signal?: AbortSignal;
}): Promise<{ blob: Blob; source: 'indexeddb' | 'network' }> {
  const {
    scene,
    voiceName,
    lessonId,
    courseId,
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    priority = 'high',
    signal
  } = params;

  const cachedBlob = await getCachedTtsBlob(voiceName, scene.narrationText);
  if (cachedBlob) {
    return { blob: cachedBlob, source: 'indexeddb' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new TtsFetchError(
      'OFFLINE_NOT_CACHED',
      'অফলাইন মোডে এই দৃশ্যের বাংলা ভয়েস এখনো সেভ করা নেই।'
    );
  }

  const cacheKey = buildTtsCacheKey(voiceName, scene.narrationText);
  let pending = inflightBlobRequests.get(cacheKey);

  if (!pending) {
    pending = requestTtsFromServerWithRetry(
      scene.narrationText,
      voiceName,
      timeoutMs,
      priority,
      signal
    )
      .then((blob) => {
        void saveCachedTtsBlob({
          voiceName,
          narrationText: scene.narrationText,
          lessonId,
          courseId,
          sceneId: scene.id,
          blob
        });
        return blob;
      })
      .finally(() => {
        inflightBlobRequests.delete(cacheKey);
      });
    inflightBlobRequests.set(cacheKey, pending);
  }

  const blob = await pending;
  return { blob, source: 'network' };
}

export async function prefetchLessonTtsAudio(params: {
  lesson: Lesson;
  course?: Course;
  voiceName: string;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<{
  cached: number;
  alreadyCached: number;
  failed: number;
  total: number;
}> {
  const { lesson, course, voiceName, onProgress, signal } = params;
  const scenes = buildLessonExplainerScenes(lesson, course);
  let cached = 0;
  let alreadyCached = 0;
  let failed = 0;
  const total = scenes.length;

  for (let i = 0; i < scenes.length; i++) {
    if (signal?.aborted) break;
    const scene = scenes[i];

    try {
      const existing = await getCachedTtsBlob(voiceName, scene.narrationText);
      if (existing) {
        alreadyCached += 1;
      } else {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          failed += 1;
        } else {
          await fetchSceneTtsAudioBlob({
            scene,
            voiceName,
            lessonId: lesson.id,
            courseId: course?.id ?? 'unknown',
            priority: 'normal',
            signal
          });
          cached += 1;
        }
      }
    } catch {
      failed += 1;
    }

    onProgress?.(i + 1, total);
  }

  return { cached, alreadyCached, failed, total };
}

export async function prefetchCoursesTtsAudio(params: {
  courses: Course[];
  voiceName: string;
  onProgress?: (
    doneScenes: number,
    totalScenes: number,
    lessonTitle: string
  ) => void;
  signal?: AbortSignal;
}): Promise<{
  cached: number;
  alreadyCached: number;
  failed: number;
  totalScenes: number;
}> {
  const { courses, voiceName, onProgress, signal } = params;
  const lessonsWithCourses = courses.flatMap((course) =>
    course.lessons.map((lesson) => ({ course, lesson }))
  );

  const allSceneEntries = lessonsWithCourses.flatMap(({ course, lesson }) =>
    buildLessonExplainerScenes(lesson, course).map((scene) => ({
      course,
      lesson,
      scene
    }))
  );

  const totalScenes = allSceneEntries.length;
  let cached = 0;
  let alreadyCached = 0;
  let failed = 0;

  for (let i = 0; i < allSceneEntries.length; i++) {
    if (signal?.aborted) break;
    const { course, lesson, scene } = allSceneEntries[i];

    try {
      const existing = await getCachedTtsBlob(voiceName, scene.narrationText);
      if (existing) {
        alreadyCached += 1;
      } else {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          failed += 1;
        } else {
          await fetchSceneTtsAudioBlob({
            scene,
            voiceName,
            lessonId: lesson.id,
            courseId: course.id,
            priority: 'normal',
            signal
          });
          cached += 1;
        }
      }
    } catch {
      failed += 1;
    }

    onProgress?.(i + 1, totalScenes, lesson.title);
  }

  return { cached, alreadyCached, failed, totalScenes };
}
