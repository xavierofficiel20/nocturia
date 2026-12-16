/**
 * Empreinte matérielle & navigateur déterministe (sans stockage local).
 * Calculée uniquement à partir des signaux matériel/GPU/écran/OS afin de survivre
 * à la suppression complète des cookies, du localStorage, du sessionStorage et du cache.
 */

const FP_SESSION_CACHE_KEY = "nocturia:fp_session_v1";
let inMemoryFingerprint: string | null = null;
let inFlightPromise: Promise<string | null> | null = null;

function fallbackDigestHex(input: string): string {
  // Deterministic 128-bit dual FNV-1a hex digest when crypto.subtle is unavailable on non-HTTPS LAN origins
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, "0");
  const partB = (h2 >>> 0).toString(16).padStart(8, "0");
  const partC = ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0");
  const partD = (Math.imul(h1 ^ 0xa5a5a5a5, h2 | 1) >>> 0).toString(16).padStart(8, "0");
  return `${partA}${partB}${partC}${partD}`;
}

async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(input);
      const digest = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // Fallback below
  }
  return fallbackDigestHex(input);
}

function getCanvasSignal(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-2d";
    ctx.textBaseline = "top";
    ctx.font = "14px 'Manrope', Arial, sans-serif";
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 0, 240, 60);
    ctx.fillStyle = "#f97316";
    ctx.fillText("Nocturia-Shield::01", 6, 8);
    ctx.fillStyle = "rgba(139, 92, 246, 0.8)";
    ctx.beginPath();
    ctx.arc(190, 30, 18, 0, Math.PI * 1.65);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.strokeRect(4, 4, 232, 52);
    return canvas.toDataURL().slice(-96);
  } catch {
    return "canvas-err";
  }
}

function getWebglSignal(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ??
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "no-webgl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const result = dbg
      ? `${String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? "")}|${String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "")}`
      : String(gl.getParameter(gl.RENDERER) ?? "webgl-basic");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return result;
  } catch {
    return "webgl-err";
  }
}

export async function getDeviceFingerprint(): Promise<string | null> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return null;
  }
  if (inMemoryFingerprint) return inMemoryFingerprint;
  try {
    const cached = window.sessionStorage?.getItem(FP_SESSION_CACHE_KEY);
    if (cached) {
      inMemoryFingerprint = cached;
      return cached;
    }
  } catch {
    // Ignore storage failures
  }
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = (async () => {
    try {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const tz = (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
        } catch {
          return "";
        }
      })();

      const traits = [
        nav.platform ?? "",
        nav.language ?? "",
        Array.isArray(nav.languages) ? nav.languages.join(",") : "",
        String(nav.hardwareConcurrency ?? ""),
        String(nav.deviceMemory ?? ""),
        String(nav.maxTouchPoints ?? 0),
        `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`,
        String(window.devicePixelRatio ?? 1),
        tz,
        getCanvasSignal(),
        getWebglSignal(),
      ].join("||");

      const hash = await sha256Hex(traits);
      inMemoryFingerprint = hash;
      try {
        window.sessionStorage?.setItem(FP_SESSION_CACHE_KEY, hash);
      } catch {
        // Ignore storage failures
      }
      return hash;
    } catch {
      return null;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}
