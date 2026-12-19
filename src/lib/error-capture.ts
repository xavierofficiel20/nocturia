// Captures the original Error out-of-band so server.ts can recover the stack
// when h3 has already swallowed the throw into a generic 500 Response.

let lastCapturedError: { error: unknown; at: number } | undefined;
const TTL_MS = 5_000;

const CLIENT_ABORT_CODES = new Set([
  "ECONNRESET",
  "EPIPE",
  "ERR_STREAM_PREMATURE_CLOSE",
  "ABORT_ERR",
]);

function record(error: unknown) {
  if (isClientAbortError(error)) return;
  lastCapturedError = { error, at: Date.now() };
}

// h3's HTTPError serializes to {"status":500,"unhandled":true,"message":"HTTPError"} —
// no stack, no cause — so a plain console.error(error) reaches the log pipeline with
// the failure detail stripped. Expand Error-like args into a string that keeps the
// message, stack, and the full cause chain.
const CAUSE_DEPTH_LIMIT = 5;
const DESCRIPTION_LENGTH_LIMIT = 8_000;

/**
 * Returns true when an error (or any error in its `cause` chain) represents a benign
 * client-side connection abort / navigation cancellation (e.g. Node `Error: aborted`,
 * `AbortError`, `ECONNRESET`, `ERR_STREAM_PREMATURE_CLOSE`).
 */
export function isClientAbortError(error: unknown): boolean {
  if (typeof error === "string") {
    const trimmed = error.trim();
    return /^(?:caused by:\s*)?(?:Error|AbortError):\s*aborted\b/i.test(trimmed);
  }

  let current: unknown = error;
  for (let depth = 0; depth < CAUSE_DEPTH_LIMIT && current != null; depth++) {
    if (typeof current === "string") {
      if (/^(?:caused by:\s*)?(?:Error|AbortError):\s*aborted\b/i.test(current.trim())) {
        return true;
      }
      break;
    }
    if (typeof current !== "object") break;

    const errObj = current as {
      name?: unknown;
      message?: unknown;
      code?: unknown;
      cause?: unknown;
    };

    if (errObj.name === "AbortError") return true;
    if (typeof errObj.code === "string" && CLIENT_ABORT_CODES.has(errObj.code)) return true;

    if (typeof errObj.message === "string") {
      const msg = errObj.message.trim().toLowerCase();
      if (
        msg === "aborted" ||
        msg === "the operation was aborted." ||
        msg === "the operation was aborted" ||
        msg === "signal is aborted without reason" ||
        msg.includes("request aborted") ||
        msg.includes("client disconnected")
      ) {
        return true;
      }
    }

    current = errObj.cause;
  }

  return false;
}

export function describeError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < CAUSE_DEPTH_LIMIT && current != null; depth++) {
    if (!(current instanceof Error)) {
      parts.push(typeof current === "string" ? current : safeStringify(current));
      break;
    }
    const label = depth === 0 ? "" : "caused by: ";
    const status = describeStatus(current);
    parts.push(`${label}${current.stack ?? `${current.name}: ${current.message}`}${status}`);
    current = current.cause;
  }
  return parts.join("\n").slice(0, DESCRIPTION_LENGTH_LIMIT);
}

function describeStatus(error: Error): string {
  const { status, statusCode } = error as { status?: unknown; statusCode?: unknown };
  const value = status ?? statusCode;
  return typeof value === "number" ? ` (status ${value})` : "";
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function isErrorLike(value: unknown): value is Error {
  return value instanceof Error;
}

// Wrap console.error so errors logged by any layer — including h3's internal
// unhandled-error logging, which this file cannot hook directly — are both
// recorded for consumeLastCapturedError and expanded before serialization.
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  // Suppress benign Node/h3 client-disconnect aborts ("Error: aborted" / "caused by: Error: aborted")
  if (args.length > 0 && args.some((arg) => isClientAbortError(arg))) {
    return;
  }

  const expanded = args.map((arg) => {
    if (!isErrorLike(arg)) return arg;
    record(arg);
    return describeError(arg);
  });
  originalConsoleError(...expanded);
};

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("error", (event) => record((event as ErrorEvent).error ?? event));
  globalThis.addEventListener("unhandledrejection", (event) =>
    record((event as PromiseRejectionEvent).reason),
  );
}

export function consumeLastCapturedError(): unknown {
  if (!lastCapturedError) return undefined;
  if (Date.now() - lastCapturedError.at > TTL_MS) {
    lastCapturedError = undefined;
    return undefined;
  }
  const { error } = lastCapturedError;
  lastCapturedError = undefined;
  return error;
}
