import { clientsClaim } from 'workbox-core';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry
} from 'workbox-precaching';
import { RangeRequestsPlugin } from 'workbox-range-requests';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import {
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate
} from 'workbox-strategies';

const EXPLAINER_AUDIO_CACHE = 'tpack-explainer-audio-v1';
const MAX_AUTO_SYNTH_PER_SESSION = 6;
const SW_FETCH_TIMEOUT_MS = 35000;
const SW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function resolveSwApiUrl(apiPath: string): string {
  if (/^https?:\/\//i.test(apiPath)) return apiPath;
  const normalized = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return SW_API_BASE_URL ? `${SW_API_BASE_URL}${normalized}` : normalized;
}

interface SwAudioPrecacheItem {
  url: string;
  text: string;
  voiceName: string;
  lessonId: string;
  courseId: string;
  sceneId: string;
  priority: 'high' | 'normal' | 'background';
}

interface SwMessagePayload {
  type?: string;
  voiceName?: string;
  mode?: 'auto' | 'manual';
  items?: SwAudioPrecacheItem[];
}

interface SwExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SwMessageEvent extends SwExtendableEvent {
  data: SwMessagePayload | undefined;
  source: { postMessage(message: unknown): void } | null;
}

interface SwWindowClient {
  postMessage(message: unknown): void;
}

interface SwGlobalScope {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
  skipWaiting(): Promise<void>;
  clients: {
    matchAll(options?: {
      type?: 'window' | 'worker' | 'sharedworker' | 'all';
      includeUncontrolled?: boolean;
    }): Promise<SwWindowClient[]>;
  };
  addEventListener(
    type: 'install' | 'activate',
    listener: (event: SwExtendableEvent) => void
  ): void;
  addEventListener(
    type: 'message',
    listener: (event: SwMessageEvent) => void
  ): void;
}

declare global {
  interface Window {
    __WB_MANIFEST?: Array<PrecacheEntry | string>;
  }
}

const sw = self as unknown as SwGlobalScope;

void sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

const rawManifest = self.__WB_MANIFEST;
const wbManifest = Array.isArray(rawManifest) ? rawManifest : [];
precacheAndRoute(wbManifest);

const hasIndexHtmlPrecached = wbManifest.some((entry) => {
  const url = typeof entry === 'string' ? entry : entry?.url;
  return url === 'index.html' || url === '/index.html';
});

if (hasIndexHtmlPrecached) {
  const precacheIndexHandler = createHandlerBoundToURL('/index.html');
  const appShellNetworkFirst = new NetworkFirst({
    cacheName: 'tpack-app-shell-v1',
    networkTimeoutSeconds: 3
  });
  registerRoute(
    new NavigationRoute(
      async (options) => {
        try {
          const response = await appShellNetworkFirst.handle(options);
          if (response && response.ok) {
            return response;
          }
        } catch {
          // Fall back to precached index.html when offline
        }
        return precacheIndexHandler(options);
      },
      {
        denylist: [/^\/api\//]
      }
    )
  );
}

// CacheFirst + RangeRequestsPlugin for all explainer video Bengali audio narrations
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    /^\/api\/tts\/audio\/[^/]+\/[a-f0-9]+\.wav$/i.test(url.pathname),
  new CacheFirst({
    cacheName: EXPLAINER_AUDIO_CACHE,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new RangeRequestsPlugin(),
      new ExpirationPlugin({
        maxEntries: 500,
        maxAgeSeconds: 60 * 60 * 24 * 90,
        purgeOnQuotaError: true
      })
    ]
  })
);

// Keep dynamic backend APIs (auth, payments, quiz validation, health, manifest) NetworkOnly
registerRoute(
  ({ url }) =>
    url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/api/tts/audio/'),
  new NetworkOnly()
);

// Cache Google Fonts stylesheets and webfonts
registerRoute(
  ({ url }) => /^https:\/\/fonts\.(googleapis|gstatic)\.com$/i.test(url.origin),
  new CacheFirst({
    cacheName: 'tpack-google-fonts-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365
      })
    ]
  })
);

// Cache course cover images & illustrations
registerRoute(
  ({ url }) => /\.(?:png|jpg|jpeg|svg|gif|webp)$/i.test(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'tpack-images-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 60 * 60 * 24 * 30
      })
    ]
  })
);

// --- Proactive Service Worker Audio Narration Precaching Engine ---

const PRIORITY_WEIGHT: Record<SwAudioPrecacheItem['priority'], number> = {
  high: 0,
  normal: 1,
  background: 2
};

let precacheQueue: SwAudioPrecacheItem[] = [];
let queuedUrls = new Set<string>();
let activeMode: 'auto' | 'manual' = 'auto';
let isPrecacheRunning = false;
let abortRequested = false;
let autoPrecachePaused = false;
let autoResumeResolvers: Array<() => void> = [];
let currentRunPromise: Promise<void> | null = null;
let sessionStats = {
  done: 0,
  total: 0,
  cached: 0,
  failed: 0
};

function wakeAutoPausedWaiters(): void {
  const resolvers = autoResumeResolvers;
  autoResumeResolvers = [];
  for (const resolve of resolvers) {
    resolve();
  }
}

async function waitWhileAutoPaused(): Promise<void> {
  if (!autoPrecachePaused || activeMode !== 'auto' || abortRequested) return;
  await Promise.race([
    new Promise<void>((resolve) => {
      autoResumeResolvers.push(resolve);
    }),
    new Promise<void>((resolve) => setTimeout(resolve, 35000))
  ]);
}

async function broadcastToClients(message: unknown): Promise<void> {
  try {
    const clients = await sw.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    for (const client of clients) {
      client.postMessage(message);
    }
  } catch {
    // Ignore client broadcast errors
  }
}

function enqueueAudioItems(
  items: SwAudioPrecacheItem[],
  mode: 'auto' | 'manual'
): void {
  if (mode === 'manual') {
    activeMode = 'manual';
  }
  let added = 0;
  for (const item of items) {
    if (!item?.url || !item?.text || !item?.voiceName) continue;
    if (queuedUrls.has(item.url)) {
      // Upgrade priority if a running lesson requests the same URL at high priority
      const existing = precacheQueue.find((q) => q.url === item.url);
      if (
        existing &&
        PRIORITY_WEIGHT[item.priority] < PRIORITY_WEIGHT[existing.priority]
      ) {
        existing.priority = item.priority;
      }
      continue;
    }
    queuedUrls.add(item.url);
    precacheQueue.push(item);
    added += 1;
  }

  if (added > 0) {
    sessionStats.total += added;
  }

  precacheQueue.sort(
    (a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
  );
}

async function isValidSwAudioBlob(blob: Blob): Promise<boolean> {
  if (!(blob instanceof Blob) || blob.size < 128) return false;
  try {
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (header.length < 12) return false;
    // RIFF....WAVE
    if (
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x41 &&
      header[10] === 0x56 &&
      header[11] === 0x45
    ) {
      return true;
    }
    // OggS / fLaC / ID3 / MP3
    if (
      (header[0] === 0x4f && header[1] === 0x67 && header[2] === 0x67 && header[3] === 0x53) ||
      (header[0] === 0x66 && header[1] === 0x4c && header[2] === 0x61 && header[3] === 0x43) ||
      (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) ||
      (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function fetchAndStoreAudioItem(
  cache: Cache,
  item: SwAudioPrecacheItem
): Promise<'cached' | 'already' | 'failed'> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SW_FETCH_TIMEOUT_MS);
  try {
    const existing = await cache.match(item.url);
    if (existing && existing.ok) {
      const existingBlob = await existing.clone().blob();
      if (await isValidSwAudioBlob(existingBlob)) {
        return 'already';
      }
      await cache.delete(item.url).catch(() => {});
    }

    let response = await fetch(resolveSwApiUrl(item.url), {
      method: 'GET',
      credentials: SW_API_BASE_URL ? 'omit' : 'same-origin',
      signal: controller.signal
    });
    if (response.status === 404) {
      response = await fetch(resolveSwApiUrl('/api/tts'), {
        method: 'POST',
        credentials: SW_API_BASE_URL ? 'omit' : 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-TTS-Priority': 'normal'
        },
        body: JSON.stringify({
          text: item.text,
          voiceName: item.voiceName
        }),
        signal: controller.signal
      });
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!response.ok || !contentType.includes('audio/')) {
      return 'failed';
    }

    const blob = await response.blob();
    if (!(await isValidSwAudioBlob(blob))) {
      return 'failed';
    }

    await cache.put(
      item.url,
      new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': blob.type || 'audio/wav',
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      })
    );
    return 'cached';
  } catch {
    return 'failed';
  } finally {
    clearTimeout(timeoutId);
  }
}

async function registerManifestBatch(
  items: SwAudioPrecacheItem[]
): Promise<Map<string, boolean>> {
  const serverCachedMap = new Map<string, boolean>();
  for (let i = 0; i < items.length; i += 40) {
    if (abortRequested) break;
    const chunk = items.slice(i, i + 40);
    try {
      const res = await fetch(resolveSwApiUrl('/api/tts/manifest'), {
        method: 'POST',
        credentials: SW_API_BASE_URL ? 'omit' : 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: chunk.map((c) => ({
            text: c.text,
            voiceName: c.voiceName
          }))
        })
      });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{ url?: string; cached?: boolean }>;
        };
        for (const entry of data.items ?? []) {
          if (entry?.url) {
            serverCachedMap.set(entry.url, Boolean(entry.cached));
          }
        }
      }
    } catch {
      // Non-fatal: individual GET/POST requests still succeed
    }
  }
  return serverCachedMap;
}

async function runPrecacheQueueLoop(): Promise<void> {
  if (isPrecacheRunning) return;
  isPrecacheRunning = true;
  abortRequested = false;

  try {
    const cache = await caches.open(EXPLAINER_AUDIO_CACHE);
    let autoSynthesizedCount = 0;
    let manifestChecked = false;
    let serverCachedMap = new Map<string, boolean>();

    while (precacheQueue.length > 0 && !abortRequested) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        break;
      }

      if (activeMode === 'auto' && autoPrecachePaused) {
        await waitWhileAutoPaused();
        if (abortRequested) break;
      }

      if (!manifestChecked) {
        manifestChecked = true;
        // Register upcoming descriptors and discover which files are already on server disk
        const uncachedCandidates: SwAudioPrecacheItem[] = [];
        for (const candidate of precacheQueue) {
          const hit = await cache.match(candidate.url);
          if (!hit || !hit.ok) {
            uncachedCandidates.push(candidate);
          }
        }
        if (uncachedCandidates.length > 0) {
          serverCachedMap = await registerManifestBatch(uncachedCandidates);
        }
      }

      if (activeMode === 'auto' && autoPrecachePaused) {
        await waitWhileAutoPaused();
        if (abortRequested) break;
      }

      const item = precacheQueue.shift();
      if (!item) break;
      queuedUrls.delete(item.url);

      const alreadyInSw = await cache.match(item.url);
      if (alreadyInSw && alreadyInSw.ok) {
        sessionStats.done += 1;
        sessionStats.cached += 1;
        await broadcastToClients({
          type: 'AUDIO_PRECACHE_PROGRESS',
          active: true,
          mode: activeMode,
          lastLessonId: item.lessonId,
          ...sessionStats
        });
        continue;
      }

      const isAlreadyOnServer = serverCachedMap.get(item.url) === true;

      // In automatic background mode, respect API/bandwidth budget while downloading
      // all server-cached files plus up to MAX_AUTO_SYNTH_PER_SESSION fresh scenes
      if (
        activeMode === 'auto' &&
        !isAlreadyOnServer &&
        item.priority !== 'high' &&
        autoSynthesizedCount >= MAX_AUTO_SYNTH_PER_SESSION
      ) {
        sessionStats.done += 1;
        continue;
      }

      const outcome = await fetchAndStoreAudioItem(cache, item);
      if (outcome === 'cached') {
        sessionStats.cached += 1;
        if (!isAlreadyOnServer) {
          autoSynthesizedCount += 1;
        }
      } else if (outcome === 'already') {
        sessionStats.cached += 1;
      } else {
        sessionStats.failed += 1;
      }
      sessionStats.done += 1;

      await broadcastToClients({
        type: 'AUDIO_PRECACHE_PROGRESS',
        active: true,
        mode: activeMode,
        lastLessonId: item.lessonId,
        ...sessionStats
      });

      // Gentle pacing to avoid saturating low-bandwidth networks or Gemini TTS quotas
      if (!abortRequested && precacheQueue.length > 0) {
        const delayMs = isAlreadyOnServer
          ? 35
          : activeMode === 'manual'
            ? 120
            : 750;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  } finally {
    const finalMode = activeMode;
    isPrecacheRunning = false;
    precacheQueue = [];
    queuedUrls.clear();
    activeMode = 'auto';
    autoPrecachePaused = false;
    wakeAutoPausedWaiters();
    await broadcastToClients({
      type: 'AUDIO_PRECACHE_PROGRESS',
      active: false,
      mode: finalMode,
      ...sessionStats
    });
    sessionStats = { done: 0, total: 0, cached: 0, failed: 0 };
    currentRunPromise = null;
  }
}

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith('tpack-explainer-audio-') &&
              name !== EXPLAINER_AUDIO_CACHE
          )
          .map((name) => caches.delete(name))
      )
    )
  );
});

sw.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload.type !== 'string') return;

  if (payload.type === 'PRECACHE_EXPLAINER_AUDIO') {
    const mode: 'auto' | 'manual' =
      payload.mode === 'manual' ? 'manual' : 'auto';
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (items.length === 0) return;

    if (mode === 'manual') {
      autoPrecachePaused = false;
      wakeAutoPausedWaiters();
    }
    if (!isPrecacheRunning) {
      sessionStats = { done: 0, total: 0, cached: 0, failed: 0 };
    }
    enqueueAudioItems(items, mode);

    if (!currentRunPromise) {
      currentRunPromise = runPrecacheQueueLoop();
    }
    event.waitUntil(currentRunPromise);
    return;
  }

  if (payload.type === 'PAUSE_AUDIO_PRECACHE') {
    autoPrecachePaused = true;
    return;
  }

  if (payload.type === 'RESUME_AUDIO_PRECACHE') {
    autoPrecachePaused = false;
    wakeAutoPausedWaiters();
    return;
  }

  if (payload.type === 'ABORT_AUDIO_PRECACHE') {
    abortRequested = true;
    autoPrecachePaused = false;
    wakeAutoPausedWaiters();
    precacheQueue = [];
    queuedUrls.clear();
    return;
  }

  if (payload.type === 'GET_AUDIO_PRECACHE_STATUS') {
    event.waitUntil(
      (async () => {
        let cachedCount = 0;
        try {
          const cache = await caches.open(EXPLAINER_AUDIO_CACHE);
          const keys = await cache.keys();
          cachedCount = keys.length;
        } catch {
          cachedCount = 0;
        }
        const statusMsg = {
          type: 'AUDIO_PRECACHE_STATUS',
          active: isPrecacheRunning,
          mode: activeMode,
          cachedCount,
          ...sessionStats
        };
        if (event.source) {
          event.source.postMessage(statusMsg);
        } else {
          await broadcastToClients(statusMsg);
        }
      })()
    );
  }
});
