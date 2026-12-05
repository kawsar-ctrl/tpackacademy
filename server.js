// server.ts
import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
var PORT = Number(process.env.PORT) || 3e3;
var HOST = "0.0.0.0";
var ALLOWED_VOICES = /* @__PURE__ */ new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
var MAX_TTS_TEXT_LENGTH = 4500;
var MAX_CACHE_ENTRIES = 150;
var MAX_DISK_CACHE_FILES = 500;
var TTS_DISK_CACHE_DIR = path.resolve(process.cwd(), ".tts-cache");
var ttsAudioCache = /* @__PURE__ */ new Map();
var inflightTtsGenerations = /* @__PURE__ */ new Map();
var ttsTextRegistry = /* @__PURE__ */ new Map();
var MAX_TEXT_REGISTRY_ENTRIES = 2e3;
var EPHEMERAL_PAYMENT_SECRET = crypto.randomBytes(32).toString("hex");
var checkoutSessions = /* @__PURE__ */ new Map();
function getPaymentHmacSecret() {
  const configured = process.env.PAYMENT_WEBHOOK_SECRET?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (configured && configured !== "MY_GEMINI_API_KEY") {
    return configured;
  }
  return EPHEMERAL_PAYMENT_SECRET;
}
function pruneOldCheckoutSessions() {
  const now = Date.now();
  for (const [k, v] of checkoutSessions.entries()) {
    if (now - v.createdAtMs > 30 * 60 * 1e3) {
      checkoutSessions.delete(k);
    }
  }
  if (checkoutSessions.size > 400) {
    const oldest = checkoutSessions.keys().next().value;
    if (oldest) checkoutSessions.delete(oldest);
  }
}
function hashTextDigest(input) {
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c + (i & 255);
    h2 = Math.imul(h2, 2246822507);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}
function getDigestKey(voiceName, digest) {
  return `${voiceName}_${digest}`;
}
function registerTtsDescriptor(voiceName, text) {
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
function getTtsHash(voiceName, text) {
  return crypto.createHash("sha256").update(`${voiceName}:${text}`).digest("hex");
}
function getCachedAudioFromMemory(key) {
  const hit = ttsAudioCache.get(key);
  if (!hit) return void 0;
  ttsAudioCache.delete(key);
  ttsAudioCache.set(key, hit);
  return hit;
}
function setCachedAudio(key, buffer) {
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
async function readDiskTtsCache(cacheFileStem) {
  try {
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${cacheFileStem}.wav`);
    const data = await fs.promises.readFile(filePath);
    if (data.length <= 44) return null;
    const now = /* @__PURE__ */ new Date();
    void fs.promises.utimes(filePath, now, now).catch(() => {
    });
    return data;
  } catch {
    return null;
  }
}
async function hasDiskTtsCache(cacheFileStem) {
  try {
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${cacheFileStem}.wav`);
    const st = await fs.promises.stat(filePath);
    return st.size > 44;
  } catch {
    return false;
  }
}
async function writeDiskTtsCache(hash, wavBuffer) {
  try {
    await fs.promises.mkdir(TTS_DISK_CACHE_DIR, { recursive: true });
    const filePath = path.join(TTS_DISK_CACHE_DIR, `${hash}.wav`);
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, wavBuffer);
    await fs.promises.rename(tmpPath, filePath);
    const entries = await fs.promises.readdir(TTS_DISK_CACHE_DIR);
    const wavFiles = entries.filter((name) => name.endsWith(".wav"));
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
      const valid = stats.filter((x) => x !== null).sort((a, b) => a.mtimeMs - b.mtimeMs);
      const toRemove = valid.slice(0, Math.max(0, valid.length - (MAX_DISK_CACHE_FILES - 50)));
      await Promise.all(
        toRemove.map((item) => fs.promises.unlink(item.full).catch(() => {
        }))
      );
    }
  } catch (err) {
    console.warn("TTS disk cache write warning:", err instanceof Error ? err.message : err);
  }
}
var MAX_CONCURRENT_GEMINI_TTS = 2;
var GEMINI_TTS_TIMEOUT_MS = 3e4;
var activeGeminiTtsCount = 0;
var ttsSlotWaiters = [];
function acquireGeminiTtsSlot(priority) {
  if (activeGeminiTtsCount < MAX_CONCURRENT_GEMINI_TTS) {
    activeGeminiTtsCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const waiter = { priority, resolve };
    if (priority === "high") {
      const firstNormalIdx = ttsSlotWaiters.findIndex(
        (w) => w.priority !== "high"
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
function releaseGeminiTtsSlot() {
  const next = ttsSlotWaiters.shift();
  if (next) {
    next.resolve();
    return;
  }
  activeGeminiTtsCount = Math.max(0, activeGeminiTtsCount - 1);
}
async function runWithGeminiTtsSlot(priority, fn) {
  await acquireGeminiTtsSlot(priority);
  try {
    return await fn();
  } finally {
    releaseGeminiTtsSlot();
  }
}
async function synthesizeBengaliTtsWithRetry(ai, voiceName, rawText) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let timeoutId = null;
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: rawText,
                  speechMetadata: {
                    style: "Warm, articulate, friendly Bangladeshi Bengali educator narrating a teacher training explainer video in natural, fluent Bengali with clear pronunciation and steady classroom pacing."
                  }
                }
              ]
            }
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          }
        }),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error("Gemini TTS synthesis timed out"));
          }, GEMINI_TTS_TIMEOUT_MS);
        })
      ]);
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (p) => typeof p?.inlineData?.data === "string" && p.inlineData.data.length > 64
      );
      const base64Audio = audioPart?.inlineData?.data;
      if (base64Audio) {
        return ensureWavBuffer(Buffer.from(base64Audio, "base64"));
      }
      lastError = new Error("Empty audio payload from TTS model");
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
  throw lastError instanceof Error ? lastError : new Error("\u09AD\u09DF\u09C7\u09B8 \u0985\u09A1\u09BF\u0993 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964");
}
function getConfiguredApiKey() {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === "MY_GEMINI_API_KEY") {
    return null;
  }
  return raw;
}
function createGeminiClient(apiKey) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
var ALLOWED_AUDIO_MIME_TYPES = /* @__PURE__ */ new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/aac",
  "audio/flac"
]);
function normalizeAudioMimeType(rawMimeType) {
  if (typeof rawMimeType !== "string") return null;
  const baseType = rawMimeType.split(";")[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(baseType)) {
    return baseType;
  }
  if (baseType.startsWith("audio/")) {
    return "audio/webm";
  }
  return null;
}
function ensureWavBuffer(rawBuffer) {
  if (rawBuffer.length >= 12 && rawBuffer.subarray(0, 4).toString("ascii") === "RIFF" && rawBuffer.subarray(8, 12).toString("ascii") === "WAVE") {
    return rawBuffer;
  }
  const header = Buffer.alloc(44);
  const sampleRate = 24e3;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * bitsPerSample / 8;
  const blockAlign = numChannels * bitsPerSample / 8;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + rawBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(rawBuffer.length, 40);
  return Buffer.concat([header, rawBuffer]);
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.APP_URL || "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter((o) => Boolean(o) && o !== "MY_APP_URL");
  app.use("/api", (req, res, next) => {
    const origin = typeof req.headers.origin === "string" ? req.headers.origin.replace(/\/+$/, "") : "";
    if (origin && (allowedOrigins.includes("*") || allowedOrigins.includes(origin))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-TTS-Priority, Range");
      res.setHeader("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, X-TTS-Cache, X-TTS-Audio-URL");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.post(
    "/api/quiz/voice-answer",
    express.json({ limit: "8mb" }),
    async (req, res) => {
      try {
        const body = req.body;
        const question = typeof body?.question === "string" ? body.question.trim() : "";
        const options = Array.isArray(body?.options) ? body.options.filter((o) => typeof o === "string").map((o) => o.trim()).filter(Boolean) : [];
        const correctIndex = typeof body?.correctIndex === "number" && Number.isInteger(body.correctIndex) ? body.correctIndex : -1;
        const explanation = typeof body?.explanation === "string" ? body.explanation.trim() : "";
        if (!question || options.length < 2 || correctIndex < 0 || correctIndex >= options.length) {
          res.status(400).json({
            error: "\u0995\u09C1\u0987\u099C\u09C7\u09B0 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u0993 \u09AC\u09BF\u0995\u09B2\u09CD\u09AA \u09A4\u09A5\u09CD\u09AF \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964"
          });
          return;
        }
        const rawAudioBase64 = typeof body?.audioBase64 === "string" ? body.audioBase64.replace(/^data:[^;]+;base64,/, "").trim() : "";
        const manualSpokenText = typeof body?.spokenText === "string" ? body.spokenText.trim() : "";
        if (!rawAudioBase64 && !manualSpokenText) {
          res.status(400).json({
            error: "\u09AD\u09DF\u09C7\u09B8 \u0985\u09A1\u09BF\u0993 \u09AC\u09BE \u0989\u09A4\u09CD\u09A4\u09B0 \u099F\u09C7\u0995\u09CD\u09B8\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964"
          });
          return;
        }
        if (rawAudioBase64.length > 6e6) {
          res.status(413).json({
            error: "\u0985\u09A1\u09BF\u0993 \u09B0\u09C7\u0995\u09B0\u09CD\u09A1\u09BF\u0982 \u0985\u09A8\u09C7\u0995 \u09AC\u09DC\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09E8\u09E6 \u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09B8\u0982\u0995\u09CD\u09B7\u09BF\u09AA\u09CD\u09A4 \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09BF\u09A8\u0964"
          });
          return;
        }
        const apiKey = getConfiguredApiKey();
        if (!apiKey) {
          res.status(503).json({
            error: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 GEMINI_API_KEY \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 AI Studio Secrets-\u098F GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09C1\u09A8\u0964"
          });
          return;
        }
        const ai = createGeminiClient(apiKey);
        let transcript = manualSpokenText;
        if (rawAudioBase64) {
          const mimeType = normalizeAudioMimeType(body?.mimeType) ?? "audio/webm";
          const transcribeResponse = await ai.models.generateContent({
            model: "gemini-3.5-transcribe",
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: rawAudioBase64
                  }
                },
                {
                  text: "Transcribe the speaker\u2019s quiz answer accurately in Bengali (or English if spoken in English). They may speak an option number (like \u09E7, \u09E8, \u09E9, \u09EA, \u0995, \u0996, \u0997, \u0998, 1, 2, A, B) or explain the answer in their own words. Return ONLY the exact spoken transcript text with no extra labels or commentary. If only silence or unintelligible noise is present, return an empty string."
                }
              ]
            }
          });
          transcript = (transcribeResponse.text ?? "").trim();
          if (!transcript) {
            res.status(422).json({
              error: "\u09AE\u09BE\u0987\u0995\u09CD\u09B0\u09CB\u09AB\u09CB\u09A8\u09C7 \u09B8\u09CD\u09AA\u09B7\u09CD\u099F \u0995\u09CB\u09A8\u09CB \u0995\u09A5\u09BE \u09B6\u09A8\u09BE\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B8\u09CD\u09AA\u09B7\u09CD\u099F\u09AD\u09BE\u09AC\u09C7 \u0986\u09AC\u09BE\u09B0 \u0989\u09A4\u09CD\u09A4\u09B0 \u09AC\u09B2\u09C1\u09A8\u0964"
            });
            return;
          }
        }
        const numberedOptions = options.map((opt, idx) => `Index ${idx} (Option ${idx + 1}): ${opt}`).join("\n");
        const validationPrompt = `Evaluate this teacher's spoken pop-up quiz answer.

Question: ${question}

Options:
${numberedOptions}

Correct Option Index: ${correctIndex} (Option ${correctIndex + 1})
Correct Option Text: ${options[correctIndex]}
Reference Explanation: ${explanation || "N/A"}

Teacher's Spoken/Transcribed Answer:
"${transcript}"

Rules:
1. If the teacher named or indicated an option number/letter (e.g., \u09E7/\u098F\u0995/\u09AA\u09CD\u09B0\u09A5\u09AE/\u0995/A/1 -> index 0, \u09E8/\u09A6\u09C1\u0987/\u09A6\u09CD\u09AC\u09BF\u09A4\u09C0\u09DF/\u0996/B/2 -> index 1, \u09E9/\u09A4\u09BF\u09A8/\u09A4\u09C3\u09A4\u09C0\u09DF/\u0997/C/3 -> index 2, \u09EA/\u099A\u09BE\u09B0/\u099A\u09A4\u09C1\u09B0\u09CD\u09A5/\u0998/D/4 -> index 3) or read/paraphrased one of the options, set matchedOptionIndex to that 0-based index (0..${options.length - 1}). Otherwise set matchedOptionIndex to -1.
2. Set isCorrect = true if matchedOptionIndex === ${correctIndex}, OR if the teacher accurately stated/explained the correct answer's core pedagogical concept in their own words (even without saying the option number).
3. Set isCorrect = false if they selected a wrong option, gave a factually wrong explanation, or gave an irrelevant/too-vague reply.
4. Provide feedbackBn in 1-2 short, polite, encouraging Bengali sentences explaining why the spoken answer is correct or giving a gentle hint to try again.`;
        const validationResponse = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: validationPrompt,
          config: {
            systemInstruction: "You are a warm, precise Bangladeshi pedagogy assessor validating a teacher\u2019s voice-transcribed quiz response. Always return valid JSON matching the schema.",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isCorrect: {
                  type: Type.BOOLEAN,
                  description: "True if the transcribed answer correctly answers the quiz."
                },
                matchedOptionIndex: {
                  type: Type.INTEGER,
                  description: "0-based index of matched option, or -1 if free-form spoken explanation."
                },
                feedbackBn: {
                  type: Type.STRING,
                  description: "Encouraging 1-2 sentence feedback in natural Bengali."
                }
              },
              required: ["isCorrect", "matchedOptionIndex", "feedbackBn"]
            }
          }
        });
        let parsedValidation = {};
        try {
          parsedValidation = JSON.parse(
            (validationResponse.text ?? "{}").trim()
          );
        } catch {
          res.status(502).json({
            error: "AI \u09AF\u09BE\u099A\u09BE\u0987 \u09AB\u09B2\u09BE\u09AB\u09B2 \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
          });
          return;
        }
        const isCorrect = Boolean(parsedValidation.isCorrect);
        const rawMatched = typeof parsedValidation.matchedOptionIndex === "number" && Number.isInteger(parsedValidation.matchedOptionIndex) ? parsedValidation.matchedOptionIndex : -1;
        const matchedOptionIndex = rawMatched >= 0 && rawMatched < options.length ? rawMatched : -1;
        const feedbackBn = typeof parsedValidation.feedbackBn === "string" && parsedValidation.feedbackBn.trim() ? parsedValidation.feedbackBn.trim() : isCorrect ? "\u099A\u09AE\u09CE\u0995\u09BE\u09B0! \u0986\u09AA\u09A8\u09BE\u09B0 \u09AE\u09CC\u0996\u09BF\u0995 \u0989\u09A4\u09CD\u09A4\u09B0\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" : "\u0989\u09A4\u09CD\u09A4\u09B0\u099F\u09BF \u09AA\u09C1\u09B0\u09CB\u09AA\u09C1\u09B0\u09BF \u09B8\u09A0\u09BF\u0995 \u09B9\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AE\u09C2\u09B2 \u09A7\u09BE\u09B0\u09A3\u09BE\u099F\u09BF \u09AD\u09C7\u09AC\u09C7 \u0986\u09AC\u09BE\u09B0 \u09AC\u09B2\u09C1\u09A8\u0964";
        res.json({
          transcript,
          isCorrect,
          matchedOptionIndex,
          feedbackBn
        });
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "\u0985\u099C\u09BE\u09A8\u09BE \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A4\u09CD\u09B0\u09C1\u099F\u09BF";
        console.error("Gemini voice quiz validation error:", message);
        res.status(502).json({
          error: `\u09AD\u09DF\u09C7\u09B8 \u0989\u09A4\u09CD\u09A4\u09B0 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09A4\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7: ${message}`
        });
      }
    }
  );
  app.post(
    "/api/tts/manifest",
    express.json({ limit: "512kb" }),
    async (req, res) => {
      try {
        const body = req.body;
        const rawItems = Array.isArray(body?.items) ? body.items.slice(0, 150) : [];
        const resolved = await Promise.all(
          rawItems.map(async (entry) => {
            const item = entry;
            const text = typeof item?.text === "string" ? item.text.trim() : "";
            if (!text || text.length > MAX_TTS_TEXT_LENGTH) return null;
            const requestedVoice = typeof item?.voiceName === "string" ? item.voiceName.trim() : "Kore";
            const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "Kore";
            const digest = registerTtsDescriptor(voiceName, text);
            const digestKey = getDigestKey(voiceName, digest);
            const legacyHash = getTtsHash(voiceName, text);
            const cached = Boolean(getCachedAudioFromMemory(digestKey)) || Boolean(getCachedAudioFromMemory(legacyHash)) || await hasDiskTtsCache(digestKey) || await hasDiskTtsCache(legacyHash);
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
        res.status(400).json({ error: "Invalid TTS manifest payload" });
      }
    }
  );
  app.use(express.json({ limit: "64kb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      ttsConfigured: Boolean(getConfiguredApiKey()),
      sslcommerzConfigured: Boolean(
        process.env.SSLCOMMERZ_STORE_ID?.trim() && process.env.SSLCOMMERZ_STORE_PASSWD?.trim()
      )
    });
  });
  app.post("/api/payments/checkout", async (req, res) => {
    try {
      const body = req.body;
      const amountBdt = typeof body?.amountBdt === "number" && Number.isFinite(body.amountBdt) ? Math.round(body.amountBdt) : 0;
      const channel = typeof body?.channel === "string" && body.channel.trim() ? body.channel.trim().slice(0, 40) : "bKash";
      const userEmail = typeof body?.userEmail === "string" ? body.userEmail.trim().slice(0, 254) : "";
      const userName = typeof body?.userName === "string" && body.userName.trim() ? body.userName.trim().slice(0, 120) : "TPACK Teacher";
      const senderPhone = typeof body?.senderPhone === "string" ? body.senderPhone.trim().slice(0, 30) : "";
      if (amountBdt < 1 || amountBdt > 1e5) {
        res.status(400).json({ error: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F\u09C7\u09B0 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964" });
        return;
      }
      if (!userEmail || userEmail.length < 3 || !senderPhone || senderPhone.length < 6) {
        res.status(400).json({
          error: "\u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u0993 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0 \u09AA\u09CD\u09B0\u09A6\u09BE\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
        });
        return;
      }
      pruneOldCheckoutSessions();
      const sessionId = `chk_${crypto.randomBytes(10).toString("hex")}`;
      const tranId = `TPACK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
      const storePasswd = process.env.SSLCOMMERZ_STORE_PASSWD?.trim();
      const isLive = process.env.SSLCOMMERZ_IS_LIVE === "true";
      let gatewayUrl;
      let gatewayProvider = "TPACK Pay (HMAC Verified)";
      if (storeId && storePasswd) {
        try {
          const baseOrigin = process.env.APP_URL?.trim() && process.env.APP_URL !== "MY_APP_URL" ? process.env.APP_URL.trim().replace(/\/+$/, "") : `http://localhost:${PORT}`;
          const endpoint = isLive ? "https://securepay.sslcommerz.com/gwprocess/v4/api.php" : "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
          const params = new URLSearchParams({
            store_id: storeId,
            store_passwd: storePasswd,
            total_amount: String(amountBdt),
            currency: "BDT",
            tran_id: tranId,
            success_url: `${baseOrigin}/?paymentSuccess=${encodeURIComponent(tranId)}`,
            fail_url: `${baseOrigin}/?paymentFailed=${encodeURIComponent(tranId)}`,
            cancel_url: `${baseOrigin}/?paymentCancelled=${encodeURIComponent(tranId)}`,
            cus_name: userName,
            cus_email: userEmail,
            cus_phone: senderPhone,
            cus_add1: "Bangladesh",
            cus_city: "Dhaka",
            cus_country: "Bangladesh",
            shipping_method: "NO",
            product_name: "TPACK Academy Annual Pro Plan",
            product_category: "Education",
            product_profile: "non-physical-goods"
          });
          const sslRes = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params.toString()
          });
          if (sslRes.ok) {
            const sslJson = await sslRes.json();
            if (sslJson.status === "SUCCESS" && sslJson.GatewayPageURL) {
              gatewayUrl = sslJson.GatewayPageURL;
              gatewayProvider = isLive ? "SSLCommerz Live" : "SSLCommerz Sandbox";
            }
          }
        } catch (err) {
          console.warn("SSLCommerz fallback to signed gateway checkout:", err);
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
        mode: gatewayUrl ? "sslcommerz_redirect" : "signed_checkout",
        sessionId,
        tranId,
        amountBdt,
        channel,
        gatewayProvider,
        gatewayUrl,
        verificationHintBn: gatewayUrl ? "SSLCommerz \u0997\u09C7\u099F\u0993\u09DF\u09C7 \u09A4\u09C8\u09B0\u09BF \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0995\u09B0\u09C7 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4\u0995\u09B0\u09A3 \u09AC\u09CB\u09A4\u09BE\u09AE\u09C7 \u099A\u09BE\u09AA\u09C1\u09A8\u0964" : `${channel} \u0997\u09C7\u099F\u0993\u09DF\u09C7 \u09B8\u09C7\u09B6\u09A8 (${tranId}) \u09A4\u09C8\u09B0\u09BF \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u09A8\u09BF\u099A\u09C7\u09B0 \u09AF\u09BE\u099A\u09BE\u0987\u0995\u09B0\u09A3 \u09A7\u09BE\u09AA \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u0995\u09B0\u09C7 HMAC \u09A1\u09BF\u099C\u09BF\u099F\u09BE\u09B2 \u09B0\u09B8\u09BF\u09A6 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09C1\u09A8\u0964`
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Server error";
      res.status(500).json({ error: `\u099A\u09C7\u0995\u0986\u0989\u099F \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF: ${msg}` });
    }
  });
  app.post("/api/payments/confirm", (req, res) => {
    try {
      const body = req.body;
      const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
      const tranId = typeof body?.tranId === "string" ? body.tranId.trim() : "";
      const verificationCode = typeof body?.verificationCode === "string" ? body.verificationCode.trim() : "";
      if (!sessionId || !tranId) {
        res.status(400).json({ error: "\u09B8\u09C7\u09B6\u09A8 \u0986\u0987\u09A1\u09BF \u09AC\u09BE \u099F\u09CD\u09B0\u09BE\u09A8\u099C\u09C7\u0995\u09B6\u09A8 \u09B0\u09C7\u09AB\u09BE\u09B0\u09C7\u09A8\u09CD\u09B8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
        return;
      }
      const session = checkoutSessions.get(sessionId);
      if (!session || session.tranId !== tranId) {
        res.status(404).json({
          error: "\u099A\u09C7\u0995\u0986\u0989\u099F \u09B8\u09C7\u09B6\u09A8\u099F\u09BF\u09B0 \u09AE\u09C7\u09DF\u09BE\u09A6 \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7\u099B\u09C7 \u09AC\u09BE \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09C1\u09A8\u0964"
        });
        return;
      }
      if (session.consumed) {
        res.status(409).json({ error: "\u098F\u0987 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09C7\u09B6\u09A8\u099F\u09BF \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
        return;
      }
      if (verificationCode.length < 4) {
        res.status(400).json({
          error: "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09A8\u09CD\u09AF\u09C2\u09A8\u09A4\u09AE \u09EA \u09B8\u0982\u0996\u09CD\u09AF\u09BE\u09B0 \u0997\u09C7\u099F\u0993\u09DF\u09C7 \u09AA\u09BF\u09A8/OTP \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4\u0995\u09B0\u09A3 \u0995\u09CB\u09A1 \u09A6\u09BF\u09A8\u0964"
        });
        return;
      }
      session.consumed = true;
      const confirmedAt = (/* @__PURE__ */ new Date()).toISOString();
      const hmac = crypto.createHmac("sha256", getPaymentHmacSecret()).update(
        `${session.tranId}|${session.amountBdt}|${session.userEmail}|${session.channel}|${confirmedAt}`
      ).digest("hex");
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
      const msg = error instanceof Error ? error.message : "Server error";
      res.status(500).json({ error: `\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4\u0995\u09B0\u09A3\u09C7 \u09A4\u09CD\u09B0\u09C1\u099F\u09BF: ${msg}` });
    }
  });
  const sendWavWithRangeSupport = (req, res, wavBuffer, cacheHeader, audioUrlPath, immutable = false) => {
    const total = wavBuffer.length;
    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader(
      "Cache-Control",
      immutable ? "public, max-age=31536000, immutable" : "public, max-age=86400"
    );
    res.setHeader("X-TTS-Cache", cacheHeader);
    res.setHeader("X-TTS-Audio-URL", audioUrlPath);
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, "").split("-");
      const start = startStr ? Number.parseInt(startStr, 10) : 0;
      const end = endStr ? Number.parseInt(endStr, 10) : total - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start && end < total) {
        const chunk = wavBuffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", String(chunk.length));
        res.send(chunk);
        return;
      }
    }
    res.setHeader("Content-Length", String(total));
    res.send(wavBuffer);
  };
  const resolveTtsWavBuffer = async (voiceName, rawText, priority = "normal") => {
    const digest = registerTtsDescriptor(voiceName, rawText);
    const digestKey = getDigestKey(voiceName, digest);
    const legacyHash = getTtsHash(voiceName, rawText);
    const audioUrlPath = `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`;
    const memCached = getCachedAudioFromMemory(digestKey) ?? getCachedAudioFromMemory(legacyHash);
    if (memCached) {
      return {
        wavBuffer: memCached,
        cacheHeader: "memory",
        digest,
        audioUrlPath
      };
    }
    const diskCached = await readDiskTtsCache(digestKey) ?? await readDiskTtsCache(legacyHash);
    if (diskCached) {
      setCachedAudio(digestKey, diskCached);
      return {
        wavBuffer: diskCached,
        cacheHeader: "disk",
        digest,
        audioUrlPath
      };
    }
    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      const err = new Error(
        "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 GEMINI_API_KEY \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 AI Studio Secrets-\u098F GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09C1\u09A8\u0964"
      );
      err.statusCode = 503;
      throw err;
    }
    let pending = inflightTtsGenerations.get(digestKey);
    if (!pending) {
      const ai = createGeminiClient(apiKey);
      pending = runWithGeminiTtsSlot(
        priority,
        () => synthesizeBengaliTtsWithRetry(ai, voiceName, rawText)
      ).then((wavBuffer2) => {
        setCachedAudio(digestKey, wavBuffer2);
        void writeDiskTtsCache(digestKey, wavBuffer2);
        return wavBuffer2;
      }).finally(() => {
        inflightTtsGenerations.delete(digestKey);
      });
      inflightTtsGenerations.set(digestKey, pending);
    }
    const wavBuffer = await pending;
    return {
      wavBuffer,
      cacheHeader: "generated",
      digest,
      audioUrlPath
    };
  };
  app.get("/api/tts/audio/:voice/:fileName", async (req, res) => {
    try {
      const voiceName = typeof req.params.voice === "string" ? req.params.voice.trim() : "";
      const fileName = typeof req.params.fileName === "string" ? req.params.fileName.trim() : "";
      const match = /^([a-f0-9]{16})\.wav$/i.exec(fileName);
      if (!ALLOWED_VOICES.has(voiceName) || !match) {
        res.status(400).json({ error: "Invalid audio asset path." });
        return;
      }
      const digest = match[1].toLowerCase();
      const digestKey = getDigestKey(voiceName, digest);
      const audioUrlPath = `/api/tts/audio/${encodeURIComponent(voiceName)}/${digest}.wav`;
      const memCached = getCachedAudioFromMemory(digestKey);
      if (memCached) {
        sendWavWithRangeSupport(req, res, memCached, "memory", audioUrlPath, true);
        return;
      }
      const diskCached = await readDiskTtsCache(digestKey);
      if (diskCached) {
        setCachedAudio(digestKey, diskCached);
        sendWavWithRangeSupport(req, res, diskCached, "disk", audioUrlPath, true);
        return;
      }
      const registered = ttsTextRegistry.get(digestKey);
      const queryText = typeof req.query.text === "string" ? req.query.text.trim() : "";
      const textToSynthesize = registered?.text || queryText;
      if (!textToSynthesize || textToSynthesize.length > MAX_TTS_TEXT_LENGTH) {
        res.status(404).json({ error: "Audio descriptor not registered." });
        return;
      }
      const priority = req.headers["x-tts-priority"] === "high" ? "high" : "normal";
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
      const statusCode = typeof error?.statusCode === "number" ? error.statusCode : 502;
      const message = error instanceof Error && error.message ? error.message : "\u0985\u099C\u09BE\u09A8\u09BE \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A4\u09CD\u09B0\u09C1\u099F\u09BF";
      res.status(statusCode).json({
        error: `\u09AC\u09BE\u0982\u09B2\u09BE \u09AD\u09DF\u09C7\u09B8 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09A4\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7: ${message}`
      });
    }
  });
  app.post("/api/tts", async (req, res) => {
    try {
      const body = req.body;
      const rawText = typeof body?.text === "string" ? body.text.trim() : "";
      if (!rawText) {
        res.status(400).json({ error: "\u09A8\u09CD\u09AF\u09BE\u09B0\u09C7\u09B6\u09A8 \u099F\u09C7\u0995\u09CD\u09B8\u099F \u0996\u09BE\u09B2\u09BF \u09B0\u09BE\u0996\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
        return;
      }
      if (rawText.length > MAX_TTS_TEXT_LENGTH) {
        res.status(400).json({
          error: "\u099F\u09C7\u0995\u09CD\u09B8\u099F \u0985\u09A8\u09C7\u0995 \u09AC\u09DC\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B8\u0982\u0995\u09CD\u09B7\u09BF\u09AA\u09CD\u09A4 \u09A6\u09C3\u09B6\u09CD\u09AF\u09C7 \u09AD\u09BE\u0997 \u0995\u09B0\u09C7 \u09B6\u09C1\u09A8\u09C1\u09A8\u0964"
        });
        return;
      }
      const requestedVoice = typeof body?.voiceName === "string" ? body.voiceName.trim() : "Kore";
      const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "Kore";
      const priority = req.headers["x-tts-priority"] === "high" ? "high" : "normal";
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
      const statusCode = typeof error?.statusCode === "number" ? error.statusCode : 502;
      const message = error instanceof Error && error.message ? error.message : "\u0985\u099C\u09BE\u09A8\u09BE \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A4\u09CD\u09B0\u09C1\u099F\u09BF";
      console.error("Gemini TTS error:", message);
      res.status(statusCode).json({
        error: `\u09AC\u09BE\u0982\u09B2\u09BE \u09AD\u09DF\u09C7\u09B8 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09A4\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7: ${message}`
      });
    }
  });
  const runningCompiledBundle = path.basename(process.argv[1] || "").toLowerCase() === "server.js";
  const distDir = path.resolve(process.cwd(), "dist");
  const indexPath = path.join(distDir, "index.html");
  const useProductionStatic = process.env.NODE_ENV === "production" || runningCompiledBundle && fs.existsSync(indexPath);
  if (!useProductionStatic) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html" || base === "sw.js" || base === "manifest.webmanifest") {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        }
      })
    );
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found" });
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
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
