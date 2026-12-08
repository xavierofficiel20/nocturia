import { getSessionFromRequest } from "./auth.server";
import { AI_MODEL, getGroqKey, runAgent, type AiEvent } from "./ai.server";

const NO_STORE = "no-store, no-cache, must-revalidate";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": NO_STORE },
  });
}

/** Limite simple en mémoire pour protéger la clé Groq. */
const buckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;

function rateLimited(request: Request): boolean {
  const session = getSessionFromRequest(request);
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const key = session?.discordId ?? forwarded.split(",")[0]?.trim() ?? "anon";
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (buckets.size > 2000) {
    for (const [entryKey, value] of buckets) if (value.resetAt < now) buckets.delete(entryKey);
  }
  return bucket.count > MAX_PER_WINDOW;
}

interface ChatBody {
  messages?: { role?: unknown; content?: unknown }[];
}

function parseHistory(body: ChatBody): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(body.messages)) return [];
  return body.messages
    .filter((message) => message && (message.role === "user" || message.role === "assistant"))
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: typeof message.content === "string" ? message.content : "",
    }))
    .filter((message) => message.content.trim().length > 0)
    .slice(-16);
}

async function handleChat(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);

  const session = getSessionFromRequest(request);
  if (session) {
    const { getSupabaseServer } = await import("./supabase.server");
    const { data } = await getSupabaseServer()
      .from("users")
      .select("is_banned")
      .eq("discord_id", session.discordId)
      .maybeSingle();
    if (data?.is_banned) return json({ ok: false, error: "ACCOUNT_BANNED" }, 403);
  }

  if (rateLimited(request)) {
    return json(
      { ok: false, error: "Trop de requêtes. Patiente une minute avant de relancer l'assistant." },
      429,
    );
  }

  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return json({ ok: false, error: "Corps de requête invalide" }, 400);
  }

  const history = parseHistory(body);
  const lastMessage = history[history.length - 1];
  if (!lastMessage || lastMessage.role !== "user") {
    return json({ ok: false, error: "Aucun message utilisateur" }, 400);
  }
  if (lastMessage.content.length > 4000) {
    return json({ ok: false, error: "Message trop long (4000 caractères max)" }, 413);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: AiEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };
      try {
        await runAgent(request, history, send);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.error("[AI] Échec de l'assistant:", detail);
        send({
          type: "error",
          message:
            detail.includes("401") || detail.toLowerCase().includes("invalid api key")
              ? "La clé Groq est refusée. Vérifie la variable GROQ_API_KEY."
              : "L'assistant est momentanément indisponible. Réessaie dans un instant.",
        });
        send({ type: "done" });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* déjà fermé */
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": NO_STORE,
      "X-Accel-Buffering": "no",
    },
  });
}

export async function handleAiRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;

  if (path === "/api/ai/status") {
    const session = getSessionFromRequest(request);
    return json({
      ok: true,
      configured: Boolean(getGroqKey()),
      model: AI_MODEL,
      authenticated: Boolean(session),
    });
  }

  if (path === "/api/ai/chat") return handleChat(request);

  return null;
}
