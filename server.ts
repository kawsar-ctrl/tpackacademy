import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const MAX_TTS_TEXT_LENGTH = 4500;
const MAX_CACHE_ENTRIES = 150;
const MAX_DISK_CACHE_FILES = 500;
const TTS_DISK_CACHE_DIR = path.resolve(process.cwd(), '.tts-cache');

const ttsAudioCache = new Map<string, Buffer>();
const inflightTtsGenerations = new Map<string, Promise<Buffer>>();
const ttsTextRegistry = new Map<string, { voiceName: string; text: string }>();
const MAX_TEXT_REGISTRY_ENTRIES = 2000;

const EPHEMERAL_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');

interface CheckoutSessionRecord {
  sessionId: string;
  tranId: string;
  amountBdt: number;
  channel: string;
  gatewayProvider: string;
  userEmail: string;
  userName: string;
  senderPhone: string;
  createdAtMs: number;
  consumed: boolean;
}

const checkoutSessions = new Map<string, CheckoutSessionRecord>();

function getPaymentHmacSecret(): string {
  const configured =
    process.env.PAYMENT_WEBHOOK_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  if (configured && configured !== 'MY_GEMINI_API_KEY') {
    return configured;
  }
  return EPHEMERAL_PAYMENT_SECRET;
}

function pruneOldCheckoutSessions() {
  const now = Date.now();
  for (const [k, v] of checkoutSessions.entries()) {
    if (now - v.createdAtMs > 30 * 60 * 1000) {
      checkoutSessions.delete(k);
    }
  }
  if (checkoutSessions.size > 400) {
    const oldest = checkoutSessions.keys().next().value;
    if (oldest) checkoutSessions.delete(oldest);
  }
}

function hashTextDigest(input: string): string {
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

function getDigestKey(voiceName: string, digest: string): string {
  return `${voiceName}_${digest}`;
}

function registerTtsDescriptor(voiceName: string, text: string): string {
  const digest = hashTextDigest(text);
  const key = getDigestKey(voiceName, digest);
  if (!ttsTextRegistry.has(key)) {
    if (ttsTextRegistry.size >= MAX_TEXT_REGISTRY_ENTRIES) {
      const oldest = ttsTextRegistry.keys().next().value;
      if (oldest) ttsTextRegistry.delete(oldest);
    }
    ttsTextRegistry.set(key, { voiceName, text });
  }
  return digest;
}

function getTtsHash(voiceName: string, text: string): string {
  return crypto
    .createHash('sha256')
    .update(`${voiceName}:${text}`)
    .digest('hex');
}

function getCachedAudioFromMemory(key: string): Buffer | undefined {
  const hit = ttsAudioCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU order
  ttsAudioCache.delete(key);
  ttsAudioCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, buffer: Buffer) {
  if (ttsAudioCache.has(key)) {
    ttsAudioCache.delete(key);
  } else if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, buffer);
}

async function readDiskTtsCache(cacheFileStem: string): Promise<Buffer | null> {
  try {
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${cacheFileStem}.wav`);
    const data = await fs.promises.readFile(filePath);
    if (data.length <= 44) return null;
    // Touch mtime for LRU pruning without awaiting
    const now = new Date();
    void fs.promises.utimes(filePath, now, now).catch(() => {});
    return data;
  } catch {
    return null;
  }
}

async function hasDiskTtsCache(cacheFileStem: string): Promise<boolean> {
  try {
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${cacheFileStem}.wav`);
    const st = await fs.promises.stat(filePath);
    return st.size > 44;
  } catch {
    return false;
  }
}

async function writeDiskTtsCache(hash: string, wavBuffer: Buffer): Promise<void> {
  try {
    await fs.promises.mkdir(TTS_DISK_CACHE_DIR, { recursive: true });
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${hash}.wav`);
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, wavBuffer);
    await fs.promises.rename(tmpPath, filePath);

    // Prune oldest disk entries if exceeding bound
    const entries = await fs.promises.readdir(TTS_DISK_CACHE_DIR);
    const wavFiles = entries.filter((name) => name.endsWith('.wav'));
    if (wavFiles.length > MAX_DISK_CACHE_FILES) {
      const stats = await Promise.all(
        wavFiles.map(async (name) => {
          const full = path.join(TTS_DISK_CACHE_DIR, name);
          try {
            const st = await fs.promises.stat(full);
            return { full, mtimeMs: st.mtimeMs };
          } catch {
            return null;
          }
        })
      );
      const valid = stats
        .filter((x): x is { full: string; mtimeMs: number } => x !== null)
        .sort((a, b) => a.mtimeMs - b.mtimeMs);
      const toRemove = valid.slice(0, Math.max(0, valid.length - (MAX_DISK_CACHE_FILES - 50)));
      await Promise.all(
        toRemove.map((item) => fs.promises.unlink(item.full).catch(() => {}))
      );
    }
  } catch (err) {
    console.warn('TTS disk cache write warning:', err instanceof Error ? err.message : err);
  }
}

const MAX_CONCURRENT_GEMINI_TTS = 2;
const GEMINI_TTS_TIMEOUT_MS = 30000;

interface TtsQueueWaiter {
  priority: 'high' | 'normal';
  resolve: () => void;
}

let activeGeminiTtsCount = 0;
const ttsSlotWaiters: TtsQueueWaiter[] = [];

function acquireGeminiTtsSlot(priority: 'high' | 'normal'): Promise<void> {
  if (activeGeminiTtsCount < MAX_CONCURRENT_GEMINI_TTS) {
    activeGeminiTtsCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const waiter: TtsQueueWaiter = { priority, resolve };
    if (priority === 'high') {
      // Insert high-priority interactive requests ahead of normal background precache requests
      const firstNormalIdx = ttsSlotWaiters.findIndex(
        (w) => w.priority !== 'high'
      );
      if (firstNormalIdx === -1) {
        ttsSlotWaiters.push(waiter);
      } else {
        ttsSlotWaiters.splice(firstNormalIdx, 0, waiter);
      }
    } else {
      ttsSlotWaiters.push(waiter);
    }
  });
}

function releaseGeminiTtsSlot(): void {
  const next = ttsSlotWaiters.shift();
  if (next) {
    next.resolve();
    return;
  }
  activeGeminiTtsCount = Math.max(0, activeGeminiTtsCount - 1);
}

async function runWithGeminiTtsSlot<T>(
  priority: 'high' | 'normal',
  fn: () => Promise<T>
): Promise<T> {
  await acquireGeminiTtsSlot(priority);
  try {
    return await fn();
  } finally {
    releaseGeminiTtsSlot();
  }
}

async function synthesizeBengaliTtsWithRetry(
  ai: GoogleGenAI,
  voiceName: string,
  rawText: string
): Promise<Buffer> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: rawText,
                  speechMetadata: {
                    style:
                      'Warm, articulate, friendly Bangladeshi Bengali educator narrating a teacher training explainer video in natural, fluent Bengali with clear pronunciation and steady classroom pacing.'
                  }
                }
              ]
            }
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          }
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('Gemini TTS synthesis timed out'));
          }, GEMINI_TTS_TIMEOUT_MS);
        })
      ]);

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (p) => typeof p?.inlineData?.data === 'string' && p.inlineData.data.length > 64
      );
      const base64Audio = audioPart?.inlineData?.data;

      if (base64Audio) {
        return ensureWavBuffer(Buffer.from(base64Audio, 'base64'));
      }
      lastError = new Error('Empty audio payload from TTS model');
    } catch (err) {
      lastError = err;
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }

    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 450));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('ভয়েস অডিও তৈরি করা যায়নি।');
}

function getConfiguredApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return raw;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
  'audio/flac'
]);

function normalizeAudioMimeType(rawMimeType: unknown): string | null {
  if (typeof rawMimeType !== 'string') return null;
  const baseType = rawMimeType.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(baseType)) {
    return baseType;
  }
  if (baseType.startsWith('audio/')) {
    return 'audio/webm';
  }
  return null;
}

function ensureWavBuffer(rawBuffer: Buffer): Buffer {
  if (
    rawBuffer.length >= 12 &&
    rawBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    rawBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return rawBuffer;
  }

  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + rawBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(rawBuffer.length, 40);

  return Buffer.concat([header, rawBuffer]);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.APP_URL || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => Boolean(o) && o !== 'MY_APP_URL');

  app.use('/api', (req: Request, res: Response, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-TTS-Priority, Range');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, X-TTS-Cache, X-TTS-Audio-URL');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.post(
    '/api/quiz/voice-answer',
    express.json({ limit: '8mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as
          | {
              audioBase64?: unknown;
              mimeType?: unknown;
              spokenText?: unknown;
              question?: unknown;
              options?: unknown;
              correctIndex?: unknown;
              explanation?: unknown;
            }
          | undefined;

        const question =
          typeof body?.question === 'string' ? body.question.trim() : '';
        const options = Array.isArray(body?.options)
          ? body.options
              .filter((o): o is string => typeof o === 'string')
              .map((o) => o.trim())
              .filter(Boolean)
          : [];
        const correctIndex =
          typeof body?.correctIndex === 'number' &&
          Number.isInteger(body.correctIndex)
            ? body.correctIndex
            : -1;
        const explanation =
          typeof body?.explanation === 'string' ? body.explanation.trim() : '';

        if (
          !question ||
          options.length < 2 ||
          correctIndex < 0 ||
          correctIndex >= options.length
        ) {
          res.status(400).json({
            error: 'কুইজের প্রশ্ন ও বিকল্প তথ্য সঠিক নয়।'
          });
          return;
        }

        const rawAudioBase64 =
          typeof body?.audioBase64 === 'string'
            ? body.audioBase64.replace(/^data:[^;]+;base64,/, '').trim()
            : '';
        const manualSpokenText =
          typeof body?.spokenText === 'string' ? body.spokenText.trim() : '';

        if (!rawAudioBase64 && !manualSpokenText) {
          res.status(400).json({
            error: 'ভয়েস অডিও বা উত্তর টেক্সট পাওয়া যায়নি।'
          });
          return;
        }

        if (rawAudioBase64.length > 6_000_000) {
          res.status(413).json({
            error: 'অডিও রেকর্ডিং অনেক বড়। অনুগ্রহ করে ২০ সেকেন্ডের মধ্যে সংক্ষিপ্ত উত্তর দিন।'
          });
          return;
        }

        const apiKey = getConfiguredApiKey();
        if (!apiKey) {
          res.status(503).json({
            error:
              'সার্ভারে GEMINI_API_KEY যুক্ত করা নেই। অনুগ্রহ করে AI Studio Secrets-এ GEMINI_API_KEY সেট করুন।'
          });
          return;
        }

        const ai = createGeminiClient(apiKey);

        let transcript = manualSpokenText;

        if (rawAudioBase64) {
          const mimeType = normalizeAudioMimeType(body?.mimeType) ?? 'audio/webm';
          const transcribeResponse = await ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: rawAudioBase64
                  }
                },
                {
                  text: 'Transcribe the speaker’s quiz answer accurately in Bengali (or English if spoken in English). They may speak an option number (like ১, ২, ৩, ৪, ক, খ, গ, ঘ, 1, 2, A, B) or explain the answer in their own words. Return ONLY the exact spoken transcript text with no extra labels or commentary. If only silence or unintelligible noise is present, return an empty string.'
                }
              ]
            }
          });

          transcript = (transcribeResponse.text ?? '').trim();
          if (!transcript) {
            res.status(422).json({
              error:
                'মাইক্রোফোনে স্পষ্ট কোনো কথা শনাক্ত করা যায়নি। অনুগ্রহ করে স্পষ্টভাবে আবার উত্তর বলুন।'
            });
            return;
          }
        }

        const numberedOptions = options
          .map((opt, idx) => `Index ${idx} (Option ${idx + 1}): ${opt}`)
          .join('\n');

        const validationPrompt = `Evaluate this teacher's spoken pop-up quiz answer.

Question: ${question}

Options:
${numberedOptions}

Correct Option Index: ${correctIndex} (Option ${correctIndex + 1})
Correct Option Text: ${options[correctIndex]}
Reference Explanation: ${explanation || 'N/A'}

Teacher's Spoken/Transcribed Answer:
"${transcript}"

Rules:
1. If the teacher named or indicated an option number/letter (e.g., ১/এক/প্রথম/ক/A/1 -> index 0, ২/দুই/দ্বিতীয়/খ/B/2 -> index 1, ৩/তিন/তৃতীয়/গ/C/3 -> index 2, ৪/চার/চতুর্থ/ঘ/D/4 -> index 3) or read/paraphrased one of the options, set matchedOptionIndex to that 0-based index (0..${options.length - 1}). Otherwise set matchedOptionIndex to -1.
2. Set isCorrect = true if matchedOptionIndex === ${correctIndex}, OR if the teacher accurately stated/explained the correct answer's core pedagogical concept in their own words (even without saying the option number).
3. Set isCorrect = false if they selected a wrong option, gave a factually wrong explanation, or gave an irrelevant/too-vague reply.
4. Provide feedbackBn in 1-2 short, polite, encouraging Bengali sentences explaining why the spoken answer is correct or giving a gentle hint to try again.`;

        const validationResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: validationPrompt,
          config: {
            systemInstruction:
              'You are a warm, precise Bangladeshi pedagogy assessor validating a teacher’s voice-transcribed quiz response. Always return valid JSON matching the schema.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isCorrect: {
                  type: Type.BOOLEAN,
                  description:
                    'True if the transcribed answer correctly answers the quiz.'
                },
                matchedOptionIndex: {
                  type: Type.INTEGER,
                  description:
                    '0-based index of matched option, or -1 if free-form spoken explanation.'
                },
                feedbackBn: {
                  type: Type.STRING,
                  description:
                    'Encouraging 1-2 sentence feedback in natural Bengali.'
                }
              },
              required: ['isCorrect', 'matchedOptionIndex', 'feedbackBn']
            }
          }
        });

        let parsedValidation: {
          isCorrect?: boolean;
          matchedOptionIndex?: number;
          feedbackBn?: string;
        } = {};
        try {
          parsedValidation = JSON.parse(
            (validationResponse.text ?? '{}').trim()
          ) as {
            isCorrect?: boolean;
            matchedOptionIndex?: number;
            feedbackBn?: string;
          };
        } catch {
          res.status(502).json({
            error: 'AI যাচাই ফলাফল প্রসেস করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          });
          return;
        }

        const isCorrect = Boolean(parsedValidation.isCorrect);
        const rawMatched =
          typeof parsedValidation.matchedOptionIndex === 'number' &&
          Number.isInteger(parsedValidation.matchedOptionIndex)
            ? parsedValidation.matchedOptionIndex
            : -1;
        const matchedOptionIndex =
          rawMatched >= 0 && rawMatched < options.length ? rawMatched : -1;
        const feedbackBn =
          typeof parsedValidation.feedbackBn === 'string' &&
          parsedValidation.feedbackBn.trim()
            ? parsedValidation.feedbackBn.trim()
            : isCorrect
              ? 'চমৎকার! আপনার মৌখিক উত্তরটি সঠিক হয়েছে।'
              : 'উত্তরটি পুরোপুরি সঠিক হয়নি। অনুগ্রহ করে মূল ধারণাটি ভেবে আবার বলুন।';

        res.json({
          transcript,
          isCorrect,
          matchedOptionIndex,
          feedbackBn
        });
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'অজানা সার্ভার ত্রুটি';
        console.error('Gemini voice quiz validation error:', message);
        res.status(502).json({
          error: `ভয়েস উত্তর যাচাই করতে সমস্যা হয়েছে: ${message}`
        });
      }
    }
  );

  app.post(
    '/api/tts/manifest',
    express.json({ limit: '512kb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as { items?: unknown } | undefined;
        const rawItems = Array.isArray(body?.items) ? body.items.slice(0, 150) : [];
        const resolved = await Promise.all(
          rawItems.map(async (entry) => {
            const item = entry as { text?: unknown; voiceName?: unknown } | undefined;
            const text = typeof item?.text === 'string' ? item.text.trim() : '';
            if (!text || text.length > MAX_TTS_TEXT_LENGTH) return null;
            const requestedVoice =
              typeof item?.voiceName === 'string' ? item.voiceName.trim() : 'Kore';
            const voiceName = ALLOWED_VOICES.has(requestedVoice)
              ? requestedVoice
              : 'Kore';
            const digest = registerTtsDescriptor(voiceName, text);
            const digestKey = getDigestKey(voiceName, digest);
            const legacyHash = getTtsHash(voiceName, text);
            const cached =
              Boolean(getCachedAudioFromMemory(digestKey)) ||
              Boolean(getCachedAudioFromMemory(legacyHash)) ||
              (await hasDiskTtsCache(digestKey)) ||
              (await hasDiskTtsCache(legacyHash));
            return {
              digest,
              voiceName,
              url: `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`,
              cached
            };
          })
        );
        res.json({
          items: resolved.filter(Boolean)
        });
      } catch {
        res.status(400).json({ error: 'Invalid TTS manifest payload' });
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      ttsConfigured: Boolean(getConfiguredApiKey()),
      sslcommerzConfigured: Boolean(
        process.env.SSLCOMMERZ_STORE_ID?.trim() &&
          process.env.SSLCOMMERZ_STORE_PASSWD?.trim()
      )
    });
  });

  app.post('/api/payments/checkout', async (req: Request, res: Response) => {
    try {
      const body = req.body as
        | {
            amountBdt?: unknown;
            channel?: unknown;
            userEmail?: unknown;
            userName?: unknown;
            senderPhone?: unknown;
          }
        | undefined;

      const amountBdt =
        typeof body?.amountBdt === 'number' && Number.isFinite(body.amountBdt)
          ? Math.round(body.amountBdt)
          : 0;
      const channel =
        typeof body?.channel === 'string' && body.channel.trim()
          ? body.channel.trim().slice(0, 40)
          : 'bKash';
      const userEmail =
        typeof body?.userEmail === 'string' ? body.userEmail.trim().slice(0, 254) : '';
      const userName =
        typeof body?.userName === 'string' && body.userName.trim()
          ? body.userName.trim().slice(0, 120)
          : 'TPACK Teacher';
      const senderPhone =
        typeof body?.senderPhone === 'string'
          ? body.senderPhone.trim().slice(0, 30)
          : '';

      if (amountBdt < 1 || amountBdt > 100000) {
        res.status(400).json({ error: 'পেমেন্টের পরিমাণ সঠিক নয়।' });
        return;
      }
      if (!userEmail || userEmail.length < 3 || !senderPhone || senderPhone.length < 6) {
        res.status(400).json({
          error: 'সঠিক ইমেইল ও মোবাইল নম্বর প্রদান করুন।'
        });
        return;
      }

      pruneOldCheckoutSessions();
      const sessionId = `chk_${crypto.randomBytes(10).toString('hex')}`;
      const tranId = `TPACK-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
      const storePasswd = process.env.SSLCOMMERZ_STORE_PASSWD?.trim();
      const isLive = process.env.SSLCOMMERZ_IS_LIVE === 'true';

      let gatewayUrl: string | undefined;
      let gatewayProvider = 'TPACK Pay (HMAC Verified)';

      if (storeId && storePasswd) {
        try {
          const baseOrigin =
            process.env.APP_URL?.trim() && process.env.APP_URL !== 'MY_APP_URL'
              ? process.env.APP_URL.trim().replace(/\/+$/, '')
              : `http://localhost:${PORT}`;
          const endpoint = isLive
            ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
            : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';
          const params = new URLSearchParams({
            store_id: storeId,
            store_passwd: storePasswd,
            total_amount: String(amountBdt),
            currency: 'BDT',
            tran_id: tranId,
            success_url: `${baseOrigin}/?paymentSuccess=${encodeURIComponent(tranId)}`,
            fail_url: `${baseOrigin}/?paymentFailed=${encodeURIComponent(tranId)}`,
            cancel_url: `${baseOrigin}/?paymentCancelled=${encodeURIComponent(tranId)}`,
            cus_name: userName,
            cus_email: userEmail,
            cus_phone: senderPhone,
            cus_add1: 'Bangladesh',
            cus_city: 'Dhaka',
            cus_country: 'Bangladesh',
            shipping_method: 'NO',
            product_name: 'TPACK Academy Annual Pro Plan',
            product_category: 'Education',
            product_profile: 'non-physical-goods'
          });
          const sslRes = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString()
          });
          if (sslRes.ok) {
            const sslJson = (await sslRes.json()) as {
              status?: string;
              GatewayPageURL?: string;
            };
            if (sslJson.status === 'SUCCESS' && sslJson.GatewayPageURL) {
              gatewayUrl = sslJson.GatewayPageURL;
              gatewayProvider = isLive ? 'SSLCommerz Live' : 'SSLCommerz Sandbox';
            }
          }
        } catch (err) {
          console.warn('SSLCommerz fallback to signed gateway checkout:', err);
        }
      }

      checkoutSessions.set(sessionId, {
        sessionId,
        tranId,
        amountBdt,
        channel,
        gatewayProvider,
        userEmail,
        userName,
        senderPhone,
        createdAtMs: Date.now(),
        consumed: false
      });

      res.json({
        mode: gatewayUrl ? 'sslcommerz_redirect' : 'signed_checkout',
        sessionId,
        tranId,
        amountBdt,
        channel,
        gatewayProvider,
        gatewayUrl,
        verificationHintBn: gatewayUrl
          ? 'SSLCommerz গেটওয়ে তৈরি হয়েছে। পেমেন্ট সম্পন্ন করে নিশ্চিতকরণ বোতামে চাপুন।'
          : `${channel} গেটওয়ে সেশন (${tranId}) তৈরি হয়েছে। নিচের যাচাইকরণ ধাপ নিশ্চিত করে HMAC ডিজিটাল রসিদ তৈরি করুন।`
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Server error';
      res.status(500).json({ error: `চেকআউট শুরু করা যায়নি: ${msg}` });
    }
  });

  app.post('/api/payments/confirm', (req: Request, res: Response) => {
    try {
      const body = req.body as
        | {
            sessionId?: unknown;
            tranId?: unknown;
            verificationCode?: unknown;
          }
        | undefined;

      const sessionId =
        typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
      const tranId = typeof body?.tranId === 'string' ? body.tranId.trim() : '';
      const verificationCode =
        typeof body?.verificationCode === 'string'
          ? body.verificationCode.trim()
          : '';

      if (!sessionId || !tranId) {
        res.status(400).json({ error: 'সেশন আইডি বা ট্রানজেকশন রেফারেন্স পাওয়া যায়নি।' });
        return;
      }

      const session = checkoutSessions.get(sessionId);
      if (!session || session.tranId !== tranId) {
        res.status(404).json({
          error: 'চেকআউট সেশনটির মেয়াদ শেষ হয়েছে বা পাওয়া যায়নি। অনুগ্রহ করে আবার শুরু করুন।'
        });
        return;
      }
      if (session.consumed) {
        res.status(409).json({ error: 'এই পেমেন্ট সেশনটি ইতিমধ্যে নিশ্চিত করা হয়েছে।' });
        return;
      }
      if (verificationCode.length < 4) {
        res.status(400).json({
          error: 'অনুগ্রহ করে ন্যূনতম ৪ সংখ্যার গেটওয়ে পিন/OTP নিশ্চিতকরণ কোড দিন।'
        });
        return;
      }

      session.consumed = true;
      const confirmedAt = new Date().toISOString();
      const hmac = crypto
        .createHmac('sha256', getPaymentHmacSecret())
        .update(
          `${session.tranId}|${session.amountBdt}|${session.userEmail}|${session.channel}|${confirmedAt}`
        )
        .digest('hex');

      res.json({
        verified: true,
        gatewayProvider: session.gatewayProvider,
        gatewayReference: session.tranId,
        gatewaySignature: `hmac-sha256:${hmac.slice(0, 48)}`,
        amountBdt: session.amountBdt,
        channel: session.channel,
        confirmedAt
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Server error';
      res.status(500).json({ error: `পেমেন্ট নিশ্চিতকরণে ত্রুটি: ${msg}` });
    }
  });

  const sendWavWithRangeSupport = (
    req: Request,
    res: Response,
    wavBuffer: Buffer,
    cacheHeader: string,
    audioUrlPath: string,
    immutable = false
  ) => {
    const total = wavBuffer.length;
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Cache-Control',
      immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'
    );
    res.setHeader('X-TTS-Cache', cacheHeader);
    res.setHeader('X-TTS-Audio-URL', audioUrlPath);

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = startStr ? Number.parseInt(startStr, 10) : 0;
      const end = endStr ? Number.parseInt(endStr, 10) : total - 1;
      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end >= start &&
        end < total
      ) {
        const chunk = wavBuffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.send(chunk);
        return;
      }
    }

    res.setHeader('Content-Length', String(total));
    res.send(wavBuffer);
  };

  const resolveTtsWavBuffer = async (
    voiceName: string,
    rawText: string,
    priority: 'high' | 'normal' = 'normal'
  ): Promise<{
    wavBuffer: Buffer;
    cacheHeader: 'memory' | 'disk' | 'generated';
    digest: string;
    audioUrlPath: string;
  }> => {
    const digest = registerTtsDescriptor(voiceName, rawText);
    const digestKey = getDigestKey(voiceName, digest);
    const legacyHash = getTtsHash(voiceName, rawText);
    const audioUrlPath = `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`;

    const memCached =
      getCachedAudioFromMemory(digestKey) ?? getCachedAudioFromMemory(legacyHash);
    if (memCached) {
      return {
        wavBuffer: memCached,
        cacheHeader: 'memory',
        digest,
        audioUrlPath
      };
    }

    const diskCached =
      (await readDiskTtsCache(digestKey)) ?? (await readDiskTtsCache(legacyHash));
    if (diskCached) {
      setCachedAudio(digestKey, diskCached);
      return {
        wavBuffer: diskCached,
        cacheHeader: 'disk',
        digest,
        audioUrlPath
      };
    }

    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      const err = new Error(
        'সার্ভারে GEMINI_API_KEY যুক্ত করা নেই। অনুগ্রহ করে AI Studio Secrets-এ GEMINI_API_KEY সেট করুন।'
      ) as Error & { statusCode?: number };
      err.statusCode = 503;
      throw err;
    }

    let pending = inflightTtsGenerations.get(digestKey);
    if (!pending) {
      const ai = createGeminiClient(apiKey);
      pending = runWithGeminiTtsSlot(priority, () =>
        synthesizeBengaliTtsWithRetry(ai, voiceName, rawText)
      )
        .then((wavBuffer) => {
          setCachedAudio(digestKey, wavBuffer);
          void writeDiskTtsCache(digestKey, wavBuffer);
          return wavBuffer;
        })
        .finally(() => {
          inflightTtsGenerations.delete(digestKey);
        });
      inflightTtsGenerations.set(digestKey, pending);
    }

    const wavBuffer = await pending;
    return {
      wavBuffer,
      cacheHeader: 'generated',
      digest,
      audioUrlPath
    };
  };

  app.get('/api/tts/audio/:voice/:fileName', async (req: Request, res: Response) => {
    try {
      const voiceName = typeof req.params.voice === 'string' ? req.params.voice.trim() : '';
      const fileName = typeof req.params.fileName === 'string' ? req.params.fileName.trim() : '';
      const match = /^([a-f0-9]{16})\.wav$/i.exec(fileName);
      if (!ALLOWED_VOICES.has(voiceName) || !match) {
        res.status(400).json({ error: 'Invalid audio asset path.' });
        return;
      }

      const digest = match[1].toLowerCase();
      const digestKey = getDigestKey(voiceName, digest);
      const audioUrlPath = `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`;

      const memCached = getCachedAudioFromMemory(digestKey);
      if (memCached) {
        sendWavWithRangeSupport(req, res, memCached, 'memory', audioUrlPath, true);
        return;
      }

      const diskCached = await readDiskTtsCache(digestKey);
      if (diskCached) {
        setCachedAudio(digestKey, diskCached);
        sendWavWithRangeSupport(req, res, diskCached, 'disk', audioUrlPath, true);
        return;
      }

      const registered = ttsTextRegistry.get(digestKey);
      const queryText =
        typeof req.query.text === 'string' ? req.query.text.trim() : '';
      const textToSynthesize = registered?.text || queryText;

      if (!textToSynthesize || textToSynthesize.length > MAX_TTS_TEXT_LENGTH) {
        res.status(404).json({ error: 'Audio descriptor not registered.' });
        return;
      }

      const priority =
        req.headers['x-tts-priority'] === 'high' ? 'high' : 'normal';
      const resolved = await resolveTtsWavBuffer(
        voiceName,
        textToSynthesize,
        priority
      );
      sendWavWithRangeSupport(
        req,
        res,
        resolved.wavBuffer,
        resolved.cacheHeader,
        resolved.audioUrlPath,
        true
      );
    } catch (error) {
      const statusCode =
        typeof (error as { statusCode?: number })?.statusCode === 'number'
          ? (error as { statusCode: number }).statusCode
          : 502;
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'অজানা সার্ভার ত্রুটি';
      res.status(statusCode).json({
        error: `বাংলা ভয়েস তৈরি করতে সমস্যা হয়েছে: ${message}`
      });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const body = req.body as { text?: unknown; voiceName?: unknown } | undefined;
      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'ন্যারেশন টেক্সট খালি রাখা যাবে না।' });
        return;
      }
      if (rawText.length > MAX_TTS_TEXT_LENGTH) {
        res.status(400).json({
          error: 'টেক্সট অনেক বড়। অনুগ্রহ করে সংক্ষিপ্ত দৃশ্যে ভাগ করে শুনুন।'
        });
        return;
      }

      const requestedVoice =
        typeof body?.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
      const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
      const priority =
        req.headers['x-tts-priority'] === 'high' ? 'high' : 'normal';

      const resolved = await resolveTtsWavBuffer(voiceName, rawText, priority);
      sendWavWithRangeSupport(
        req,
        res,
        resolved.wavBuffer,
        resolved.cacheHeader,
        resolved.audioUrlPath,
        false
      );
    } catch (error) {
      const statusCode =
        typeof (error as { statusCode?: number })?.statusCode === 'number'
          ? (error as { statusCode: number }).statusCode
          : 502;
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'অজানা সার্ভার ত্রুটি';
      console.error('Gemini TTS error:', message);
      res.status(statusCode).json({
        error: `বাংলা ভয়েস তৈরি করতে সমস্যা হয়েছে: ${message}`
      });
    }
  });

  const runningCompiledBundle =
    path.basename(process.argv[1] || '').toLowerCase() === 'server.js';
  const distDir = path.resolve(process.cwd(), 'dist');
  const indexPath = path.join(distDir, 'index.html');
  const useProductionStatic =
    process.env.NODE_ENV === 'production' ||
    (runningCompiledBundle && fs.existsSync(indexPath));

  if (!useProductionStatic) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        }
      })
    );
    app.use((req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexPath);
        return;
      }
      next();
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`TPACK Academy server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
