/**
 * Nocturia — Utilitaires purs pour la transcription vocale (audio -> texte).
 * Partagés entre le client (MediaRecorder / Web Speech) et la route serveur /api/ai/transcribe.
 */

export const MAX_TRANSCRIBE_AUDIO_BYTES = 12 * 1024 * 1024;
export const MIN_TRANSCRIBE_AUDIO_BYTES = 128;

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/flac",
  "audio/aac",
]);

const MIME_ALIASES: Record<string, string> = {
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/mp4a-latm": "audio/mp4",
  "video/webm": "audio/webm",
  "video/mp4": "audio/mp4",
  "audio/x-flac": "audio/flac",
  "audio/ogg;codecs=opus": "audio/ogg",
  "audio/webm;codecs=opus": "audio/webm",
};

const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mp4",
] as const;

const FATAL_SPEECH_ERRORS = new Set([
  "network",
  "not-allowed",
  "service-not-allowed",
  "audio-capture",
  "language-not-supported",
  "bad-grammar",
]);

const SILENCE_PLACEHOLDER_PATTERNS = [
  /^\[?(silence|inaudible|bruit|musique|music|blank_audio|no speech|aucune parole)\]?\.?$/i,
  /^\((silence|inaudible|bruit|musique|music|no speech|aucune parole)\)\.?$/i,
  /^sous-titres?\s+(r[ée]alis[ée]s?|par)\b.*$/i,
  /^merci d'avoir regard[ée]\.?$/i,
];

export function normalizeAudioMimeType(rawMime: string | null | undefined): string | null {
  if (!rawMime || typeof rawMime !== "string") return null;
  const cleaned = rawMime.trim().toLowerCase();
  if (!cleaned) return null;
  const base = cleaned.split(";")[0]?.trim() ?? "";
  if (!base) return null;
  const mapped = MIME_ALIASES[cleaned] ?? MIME_ALIASES[base] ?? base;
  return ALLOWED_AUDIO_MIMES.has(mapped) ? mapped : null;
}

export function extensionForAudioMime(mime: string): string {
  switch (mime) {
    case "audio/ogg":
      return "ogg";
    case "audio/mp4":
      return "m4a";
    case "audio/mpeg":
    case "audio/mp3":
      return "mp3";
    case "audio/wav":
      return "wav";
    case "audio/flac":
      return "flac";
    case "audio/aac":
      return "aac";
    case "audio/webm":
    default:
      return "webm";
  }
}

export function normalizeTranscriptLanguage(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "fr";
  const trimmed = raw.trim();
  const match = /^([a-z]{2})(?:[-_]([a-zA-Z]{2}))?$/.exec(trimmed);
  if (!match) return "fr";
  return (match[1] ?? "fr").toLowerCase();
}

export function cleanTranscribedText(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";
  let text = raw.replace(/\r\n/g, "\n").replace(/\s+/g, " ").trim();

  if (!text) return "";

  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("«") && text.endsWith("»"))
  ) {
    text = text.slice(1, -1).trim();
  }

  for (const pattern of SILENCE_PLACEHOLDER_PATTERNS) {
    if (pattern.test(text)) return "";
  }

  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function pickPreferredRecorderMimeType(
  isTypeSupported?: ((mime: string) => boolean) | null,
): string | null {
  if (typeof isTypeSupported !== "function") return null;
  for (const candidate of RECORDER_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(candidate)) return candidate;
    } catch {
      /* ignore unsupported probe */
    }
  }
  return null;
}

export function isFatalSpeechRecognitionError(errorCode: string | undefined | null): boolean {
  if (!errorCode) return false;
  return FATAL_SPEECH_ERRORS.has(errorCode.toLowerCase());
}
