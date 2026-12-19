import { describe, expect, it } from "vitest";
import {
  cleanTranscribedText,
  extensionForAudioMime,
  isFatalSpeechRecognitionError,
  normalizeAudioMimeType,
  normalizeTranscriptLanguage,
  pickPreferredRecorderMimeType,
} from "./ai-transcribe";
import { handleAiRoutes } from "./ai.routes";

describe("ai-transcribe pure helpers", () => {
  it("normalizes browser MediaRecorder MIME types and rejects unsafe formats", () => {
    expect(normalizeAudioMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normalizeAudioMimeType("audio/ogg; codecs=opus")).toBe("audio/ogg");
    expect(normalizeAudioMimeType("audio/x-wav")).toBe("audio/wav");
    expect(normalizeAudioMimeType("video/webm")).toBe("audio/webm");
    expect(normalizeAudioMimeType("audio/m4a")).toBe("audio/mp4");
    expect(normalizeAudioMimeType("text/html")).toBeNull();
    expect(normalizeAudioMimeType("application/javascript")).toBeNull();
    expect(normalizeAudioMimeType("")).toBeNull();
  });

  it("maps normalized MIME types to file extensions and validates language codes", () => {
    expect(extensionForAudioMime("audio/webm")).toBe("webm");
    expect(extensionForAudioMime("audio/mp4")).toBe("m4a");
    expect(extensionForAudioMime("audio/wav")).toBe("wav");
    expect(normalizeTranscriptLanguage("fr-FR")).toBe("fr");
    expect(normalizeTranscriptLanguage("en_US")).toBe("en");
    expect(normalizeTranscriptLanguage("invalid-lang-123")).toBe("fr");
    expect(normalizeTranscriptLanguage(null)).toBe("fr");
  });

  it("cleans transcribed text and suppresses silence hallucination placeholders", () => {
    expect(cleanTranscribedText("  conseille moi un bon animé  ")).toBe(
      "Conseille moi un bon animé",
    );
    expect(cleanTranscribedText("« Bonjour Yume »")).toBe("Bonjour Yume");
    expect(cleanTranscribedText('"résume Frieren"')).toBe("Résume Frieren");
    expect(cleanTranscribedText("[silence]")).toBe("");
    expect(cleanTranscribedText("(inaudible)")).toBe("");
    expect(cleanTranscribedText("Sous-titres réalisés par la communauté")).toBe("");
    expect(cleanTranscribedText("   ")).toBe("");
  });

  it("picks the best supported MediaRecorder MIME type and flags fatal Web Speech errors", () => {
    expect(
      pickPreferredRecorderMimeType((mime) => mime === "audio/mp4" || mime === "audio/webm"),
    ).toBe("audio/webm");
    expect(pickPreferredRecorderMimeType(() => false)).toBeNull();
    expect(isFatalSpeechRecognitionError("network")).toBe(true);
    expect(isFatalSpeechRecognitionError("audio-capture")).toBe(true);
    expect(isFatalSpeechRecognitionError("not-allowed")).toBe(true);
    expect(isFatalSpeechRecognitionError("no-speech")).toBe(false);
  });
});

describe("POST /api/ai/transcribe validation", () => {
  it("rejects non-POST methods with 405", async () => {
    const res = await handleAiRoutes(new Request("http://localhost:3000/api/ai/transcribe"));
    expect(res?.status).toBe(405);
  });

  it("rejects non-multipart requests with 400", async () => {
    const res = await handleAiRoutes(
      new Request("http://localhost:3000/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "hello" }),
      }),
    );
    expect(res?.status).toBe(400);
  });

  it("rejects too-short audio blobs and unsupported MIME types cleanly", async () => {
    const tinyForm = new FormData();
    tinyForm.append("audio", new Blob(["tiny"], { type: "audio/webm" }), "short.webm");
    const tinyRes = await handleAiRoutes(
      new Request("http://localhost:3000/api/ai/transcribe", {
        method: "POST",
        body: tinyForm,
      }),
    );
    expect(tinyRes?.status).toBe(400);

    const badMimeForm = new FormData();
    badMimeForm.append(
      "audio",
      new Blob([new Uint8Array(512)], { type: "text/plain" }),
      "fake.txt",
    );
    const badMimeRes = await handleAiRoutes(
      new Request("http://localhost:3000/api/ai/transcribe", {
        method: "POST",
        body: badMimeForm,
      }),
    );
    expect(badMimeRes?.status).toBe(400);
  });
});
