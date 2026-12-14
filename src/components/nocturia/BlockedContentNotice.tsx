import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, ShieldBan } from "lucide-react";
import {
  BLOCKED_CONTENT_COPY,
  CONTENT_SUSPENSION_DELAY_MS,
  CONTENT_SUSPENSION_DELAY_SECONDS,
  computePendingCountdownSeconds,
} from "@/lib/content-safety";
import { scheduleContentViolationSuspension, useContentSuspension } from "@/lib/content-suspension";

interface BlockedContentNoticeProps {
  variant?: "page" | "inline";
  query?: string;
  animeId?: number;
  onClear?: () => void;
}

function SuspensionCountdownBanner({
  remainingSeconds,
  progressPercent,
}: {
  remainingSeconds: number;
  progressPercent: number;
}) {
  return (
    <div
      data-testid="suspension-countdown"
      className="mx-auto mt-5 max-w-md rounded-2xl border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-left"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-red-200">
          <Clock className="h-3.5 w-3.5 shrink-0 text-red-300" />
          <span>{BLOCKED_CONTENT_COPY.suspensionWarningPrefix}</span>
        </span>
        <span className="font-mono text-sm font-bold text-red-100 tabular-nums">
          {remainingSeconds} s
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 to-red-500 transition-[width] duration-200 ease-linear"
          style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] text-red-200/80">
        Prenez le temps de lire ce message — votre compte sera suspendu 1 heure automatiquement.
      </p>
    </div>
  );
}

export function BlockedContentNotice({
  variant = "page",
  query,
  animeId,
  onClear,
}: BlockedContentNoticeProps) {
  const { pendingTriggerAtMs } = useContentSuspension();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    scheduleContentViolationSuspension({ query: query ?? null, animeId: animeId ?? null });
  }, [query, animeId]);

  useEffect(() => {
    if (!pendingTriggerAtMs) return undefined;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(timer);
  }, [pendingTriggerAtMs]);

  const remainingSeconds = pendingTriggerAtMs
    ? computePendingCountdownSeconds(pendingTriggerAtMs, nowMs)
    : CONTENT_SUSPENSION_DELAY_SECONDS;
  const remainingMs = pendingTriggerAtMs
    ? Math.max(0, pendingTriggerAtMs - nowMs)
    : CONTENT_SUSPENSION_DELAY_MS;
  const progressPercent = (remainingMs / CONTENT_SUSPENSION_DELAY_MS) * 100;

  if (variant === "inline") {
    return (
      <div
        role="alert"
        data-testid="blocked-content-notice"
        className="mx-auto my-4 max-w-2xl rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] px-6 py-8 text-center"
      >
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-full border border-amber-400/30 bg-amber-500/15 text-amber-300">
          <ShieldBan className="h-5 w-5" />
        </div>
        <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-amber-300/90">
          {BLOCKED_CONTENT_COPY.eyebrow}
        </p>
        <h3 className="mt-1.5 font-serif text-xl font-medium text-foreground">
          {BLOCKED_CONTENT_COPY.title}
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-foreground/85">
          {BLOCKED_CONTENT_COPY.message}
        </p>
        {query ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            Recherche bloquée : « {query} »
          </p>
        ) : null}
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
          {BLOCKED_CONTENT_COPY.submessage}
        </p>

        <SuspensionCountdownBanner
          remainingSeconds={remainingSeconds}
          progressPercent={progressPercent}
        />

        {onClear ? (
          <div className="mt-5">
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-10 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.1]"
            >
              Effacer la recherche
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section
      role="alert"
      data-testid="blocked-content-notice"
      className="mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-5 pb-20 pt-32 text-center"
    >
      <div className="w-full rounded-3xl border border-amber-400/25 bg-surface/85 px-6 py-10 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.85)] sm:px-10 sm:py-12">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-amber-400/30 bg-amber-500/15 text-amber-300">
          <ShieldBan className="h-6 w-6" />
        </div>
        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-amber-300/90">
          {BLOCKED_CONTENT_COPY.eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          {BLOCKED_CONTENT_COPY.title}
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-foreground/90 sm:text-base">
          {BLOCKED_CONTENT_COPY.message}
        </p>
        <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {BLOCKED_CONTENT_COPY.submessage}
        </p>

        <SuspensionCountdownBanner
          remainingSeconds={remainingSeconds}
          progressPercent={progressPercent}
        />

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/catalogue"
            className="nx-gradient-btn inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-semibold"
          >
            Explorer le catalogue
          </Link>
          <Link
            to="/"
            className="inline-flex h-11 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] px-6 text-sm font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08]"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </section>
  );
}
