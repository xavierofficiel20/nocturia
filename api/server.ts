import type { IncomingMessage, ServerResponse } from "http";
import serverEntry from "@/server";

/**
 * Vercel Serverless adapter for TanStack Start.
 *
 * Vercel passes Node.js IncomingMessage/ServerResponse, but src/server.ts
 * exposes a Web Fetch handler (fetch(request: Request, env, ctx): Response).
 * This adapter converts between the two.
 */

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    /* ---------- Build a Web Fetch Request from the Node.js request ---------- */
    const isSecure =
      (req.socket as { encrypted?: boolean } | undefined)?.encrypted ??
      (req.headers["x-forwarded-proto"]?.toString() === "https");

    const url = new URL(
      `${isSecure ? "https" : "http"}://${req.headers.host}${req.url ?? "/"}`,
    );

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers ?? {})) {
      if (value !== undefined) {
        headers[key] = Array.isArray(value) ? value.join(",") : value;
      }
    }

    const body =
      req.method === "GET" || req.method === "HEAD"
        ? undefined
        : await readBody(req);

    const requestInit: RequestInit = {
      method: req.method ?? "GET",
      headers,
    };

    if (req.method !== "GET" && req.method !== "HEAD" && body) {
      requestInit.body = body;
    }

    const request = new Request(url.toString(), requestInit);

    /* ---------- Call the TanStack Start fetch handler ---------- */
    const response = await serverEntry.fetch(request, {}, {});

    /* ---------- Write the Web Fetch Response back to Node.js ---------- */
    res.statusCode = response.status;
    res.statusMessage = response.statusText;

    for (const [key, value] of response.headers.entries()) {
      res.setHeader(key, value);
    }

    const bodyBuffer = Buffer.from(await response.arrayBuffer());
    res.end(bodyBuffer);
  } catch (error) {
    console.error("[Vercel adapter] Unhandled error:", error);
    res.statusCode = 500;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end("<h1>This page didn't load</h1>");
  }
}

/** Read the full request body as a string. */
function readBody(req: IncomingMessage): Promise<string | undefined> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString() || undefined));
    req.on("error", () => resolve(undefined));
  });
}
