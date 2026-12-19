/**
 * Nocturia — Transcription vocale côté serveur (Gemini 3.5 Transcribe + repli Groq Whisper).
 * Les clés API restent strictement côté serveur dans process.env.
 */
import { GoogleGenAI } from "@google/genai";
import { getProviderKey } from "./ai.providers";
import {
  MAX_TRANSCRIBE_AUDIO_BYTES,
  MIN_TRANSCRIBE_AUDIO_BYTES,
  cleanTranscribedText,
  extensionForAudioMime,
  normalizeAudioMimeType,
  normalizeTranscriptLanguage,
} from "./ai-transcribe";

export type TranscribeProviderId = "gemini" | "groq";

export interface TranscribeAudioInput {
  buffer: Buffer;
  mimeType: string;
  language?: string | null;
}

export interface TranscribeAudioResult {
  text: string;
  provider: TranscribeProviderId;
}

export class TranscribeServiceError extends Error {
  readonly code:
    "INVALID_AUDIO" | "AUDIO_TOO_LARGE" | "UNSUPPORTED_MIME" | "NOT_CONFIGURED" | "UPSTREAM_FAILED";
  readonly status: number;

  constructor(code: TranscribeServiceError["code"], message: string, status: number) {
    super(message);
    this.name = "TranscribeServiceError";
    this.code = code;
    this.status = status;
  }
}

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioAiKey: string | null = null;

function getGeminiApiKey(): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  const key = process.env["GEMINI_API_KEY"]?.trim();
  return key ? key : undefined;
}

function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  if (cachedAudioAi && cachedAudioAiKey === apiKey) {
    return cachedAudioAi;
  }
  // gemini-3.5-transcribe requires v1beta on @google/genai >= 3.0.0
  cachedAudioAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  cachedAudioAiKey = apiKey;
  return cachedAudioAi;
}

export function isAudioTranscriptionConfigured(): boolean {
  return Boolean(getGeminiApiKey() || getProviderKey("groq"));
}

async function transcribeWithGemini(
  buffer: Buffer,
  mimeType: string,
  language: string,
): Promise<string> {
  const audioAi = getAudioAiClient();
  if (!audioAi) {
    throw new TranscribeServiceError("NOT_CONFIGURED", "Transcription Gemini indisponible.", 503);
  }

  const languageHint =
    language === "fr"
      ? "en français (ou dans la langue parlée si différente)"
      : `dans la langue "${language}" (ou la langue détectée)`;

  const interaction = await audioAi.interactions.create({
    model: "gemini-3.5-transcribe",
    input: [
      {
        type: "audio",
        data: buffer.toString("base64"),
        mime_type: mimeType as
          | "audio/webm"
          | "audio/wav"
          | "audio/mp3"
          | "audio/ogg"
          | "audio/mp4"
          | "audio/flac"
          | "audio/aac",
      },
      {
        type: "text",
        text: `Transcris fidèlement la voix de cet enregistrement ${languageHint}. Réponds uniquement avec le texte parlé, sans commentaire ni guillemets. S'il n'y a aucune parole audible, réponds une chaîne vide.`,
      },
    ],
    store: false,
  });

  return cleanTranscribedText(interaction.output_text ?? "");
}

async function transcribeWithGroqWhisper(
  buffer: Buffer,
  mimeType: string,
  language: string,
): Promise<string> {
  const groqKey = getProviderKey("groq");
  if (!groqKey) {
    throw new TranscribeServiceError("NOT_CONFIGURED", "Transcription Groq indisponible.", 503);
  }

  const ext = extensionForAudioMime(mimeType);
  const form = new FormData();
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(buffer);
  const audioBlob = new Blob([bytes], { type: mimeType });
  form.append("file", audioBlob, `dictation.${ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("language", language);
  form.append("response_format", "json");
  form.append("temperature", "0");

  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${groqKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(25_000),
  });

  const rawText = await response.text().catch(() => "");
  let parsed: { text?: unknown; error?: { message?: string } } = {};
  try {
    parsed = JSON.parse(rawText) as { text?: unknown; error?: { message?: string } };
  } catch {
    parsed = {};
  }

  if (!response.ok) {
    const detail = parsed.error?.message || `HTTP ${response.status}`;
    throw new TranscribeServiceError(
      "UPSTREAM_FAILED",
      `Échec transcription Groq (${detail})`,
      502,
    );
  }

  const text = typeof parsed.text === "string" ? parsed.text : "";
  return cleanTranscribedText(text);
}

export async function transcribeAudioBuffer(
  input: TranscribeAudioInput,
): Promise<TranscribeAudioResult> {
  if (!input.buffer || input.buffer.byteLength < MIN_TRANSCRIBE_AUDIO_BYTES) {
    throw new TranscribeServiceError(
      "INVALID_AUDIO",
      "Enregistrement audio vide ou trop court.",
      400,
    );
  }
  if (input.buffer.byteLength > MAX_TRANSCRIBE_AUDIO_BYTES) {
    throw new TranscribeServiceError(
      "AUDIO_TOO_LARGE",
      "L'enregistrement audio dépasse la limite autorisée (12 Mo).",
      413,
    );
  }

  const normalizedMime = normalizeAudioMimeType(input.mimeType);
  if (!normalizedMime) {
    throw new TranscribeServiceError("UNSUPPORTED_MIME", "Format audio non pris en charge.", 400);
  }

  const language = normalizeTranscriptLanguage(input.language);
  const hasGemini = Boolean(getGeminiApiKey());
  const hasGroq = Boolean(getProviderKey("groq"));

  if (!hasGemini && !hasGroq) {
    throw new TranscribeServiceError(
      "NOT_CONFIGURED",
      "Service de transcription audio non configuré sur le serveur.",
      503,
    );
  }

  const errors: string[] = [];

  if (hasGemini) {
    try {
      const text = await transcribeWithGemini(input.buffer, normalizedMime, language);
      return { text, provider: "gemini" };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.warn("[AI Transcribe] Gemini warning:", detail);
      errors.push(detail);
    }
  }

  if (hasGroq) {
    try {
      const text = await transcribeWithGroqWhisper(input.buffer, normalizedMime, language);
      return { text, provider: "groq" };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.warn("[AI Transcribe] Groq warning:", detail);
      errors.push(detail);
    }
  }

  throw new TranscribeServiceError(
    "UPSTREAM_FAILED",
    errors[0] || "La transcription vocale a échoué. Réessaie dans un instant.",
    502,
  );
}
