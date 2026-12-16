import { useEffect, useMemo, useState } from "react";
import { LogOut, MessageCircle, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import { CONTENT_SUSPENSION_DURATION_MS } from "@/lib/content-safety";
import { buildSuspensionPresentation } from "@/lib/suspension-copy";

interface AccountSuspendedScreenProps {
  reason: string | null | undefined;
  expiresAt?: string | null | undefined;
  durationLabel?: string | null | undefined;
  bannedAt?: string | null | undefined;
  banKind?: "account" | "network" | undefined;
  contactDiscordUrl?: string | undefined;
  isAuthenticated?: boolean | undefined;
  onSignOut?: (() => void) | undefined;
  onExpired?: (() => void) | undefined;
}

function formatClockDisplay(
  expiresAtIso: string,
  nowMs: number,
): {
  clock: string;
  remainingMs: number;
} {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return { clock: "00:00", remainingMs: 0 };
  const remainingMs = Math.max(0, expiresMs - nowMs);
  const totalSec = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return { clock: `${hours}:${mm}:${ss}`, remainingMs };
  }
  return { clock: `${mm}:${ss}`, remainingMs };
}

function formatFrenchDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const DIAL_RADIUS = 88;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

export function AccountSuspendedScreen({
  reason,
  expiresAt,
  durationLabel,
  bannedAt,
  banKind = "account",
  contactDiscordUrl,
  isAuthenticated,
  onSignOut,
  onExpired,
}: AccountSuspendedScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!expiresAt) return undefined;
    const expiresMs = Date.parse(expiresAt);
    if (!Number.isFinite(expiresMs)) return undefined;

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresMs) {
        window.clearInterval(timer);
        onExpired?.();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpired]);

  const presentation = useMemo(
    () =>
      buildSuspensionPresentation({
        reason,
        expiresAt: expiresAt ?? null,
        durationLabel: durationLabel ?? null,
        banKind,
      }),
    [reason, expiresAt, durationLabel, banKind],
  );

  const totalDurationMs = useMemo(() => {
    if (expiresAt && bannedAt) {
      const diff = Date.parse(expiresAt) - Date.parse(bannedAt);
      if (Number.isFinite(diff) && diff > 0) return diff;
    }
    return CONTENT_SUSPENSION_DURATION_MS;
  }, [expiresAt, bannedAt]);

  const { clock, remainingMs } = expiresAt
    ? formatClockDisplay(expiresAt, nowMs)
    : { clock: null, remainingMs: 0 };

  const progressRatio = expiresAt
    ? Math.max(0, Math.min(1, remainingMs / Math.max(1000, totalDurationMs)))
    : 0;
  const strokeOffset = DIAL_CIRCUMFERENCE * (1 - progressRatio);

  const dialTicks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, idx) => {
        const angle = (idx / 60) * 360;
        const isMajor = idx % 5 === 0;
        return { idx, angle, isMajor };
      }),
    [],
  );

  const isTimed = Boolean(expiresAt && clock);
  const accentText = presentation.kind === "temporary" ? "text-amber-300" : "text-rose-300";

  return (
    <main
      role="alert"
      data-testid="account-suspended-screen"
      className="relative isolate grid min-h-screen place-items-center overflow-hidden bg-background px-4 py-10 sm:px-8 sm:py-16"
    >
      {/* Subtle nocturnal editorial light field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            presentation.kind === "temporary"
              ? "radial-gradient(62% 48% at 50% 0%, rgba(245, 158, 11, 0.14) 0%, rgba(12, 14, 22, 0) 70%), radial-gradient(45% 40% at 85% 95%, rgba(244, 63, 94, 0.1) 0%, rgba(12, 14, 22, 0) 72%)"
              : "radial-gradient(62% 48% at 50% 0%, rgba(244, 63, 94, 0.15) 0%, rgba(12, 14, 22, 0) 70%), radial-gradient(45% 40% at 85% 95%, rgba(217, 119, 6, 0.08) 0%, rgba(12, 14, 22, 0) 72%)",
        }}
      />

      <div className="nx-ai-living-frame w-full max-w-[1040px]">
        <div
          aria-hidden="true"
          className={
            presentation.kind === "temporary"
              ? "nx-ban-living-glow nx-ban-living-glow-amber"
              : "nx-ban-living-glow"
          }
        />

        <section className="nx-ai-living-inner relative overflow-hidden">
          <div className="grid grid-cols-1 items-stretch lg:grid-cols-[1.3fr_0.82fr]">
            {/* Left column: clear human editorial explanation, official decision record, appeal steps */}
            <div className="flex flex-col justify-between p-7 sm:p-10 lg:p-12">
              <div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2 font-serif text-sm font-medium text-foreground">
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-tr from-primary to-amber-300/90 shadow-[inset_-4px_-2px_0_0_#0b0d15]"
                    />
                    Nocturia
                  </span>
                  <span aria-hidden="true" className="text-foreground/25">
                    ·
                  </span>
                  <span className={`font-medium ${accentText}`}>{presentation.kicker}</span>
                </div>

                <h1 className="mt-5 text-balance font-serif text-3xl font-medium leading-[1.08] tracking-tight text-foreground sm:text-4xl lg:text-[40px]">
                  {presentation.title}
                </h1>

                <p className="mt-4 max-w-[54ch] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                  {presentation.lead}
                </p>

                {/* Decision record */}
                <dl className="mt-7 divide-y divide-white/[0.07] border-y border-white/[0.09] text-sm">
                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-xs text-muted-foreground">Motif retenu</dt>
                    <dd className="font-medium text-foreground sm:text-right">
                      {presentation.cleanReason}
                    </dd>
                  </div>

                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-xs text-muted-foreground">Type de mesure</dt>
                    <dd className="font-medium text-foreground sm:text-right">
                      {presentation.measureLabel}
                    </dd>
                  </div>

                  {expiresAt ? (
                    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                      <dt className="text-xs text-muted-foreground">Réouverture automatique</dt>
                      <dd className="font-mono text-xs text-foreground/90 tabular-nums sm:text-right">
                        {formatFrenchDateTime(expiresAt)}
                      </dd>
                    </div>
                  ) : null}

                  {bannedAt ? (
                    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                      <dt className="text-xs text-muted-foreground">Décision enregistrée</dt>
                      <dd className="font-mono text-xs text-muted-foreground tabular-nums sm:text-right">
                        {formatFrenchDateTime(bannedAt)}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {/* Appeal checklist in subtle frosted glass */}
                <div className="nx-liquid-glass-subtle mt-6 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-semibold tracking-wide text-foreground">
                    Besoin d&apos;une vérification ?
                  </p>
                  <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                    {presentation.appealSteps.map((step, index) => (
                      <li key={step} className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-[11px] font-semibold text-foreground/55 tabular-nums">
                          0{index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-7 flex flex-wrap items-center gap-3 pt-1">
                {contactDiscordUrl ? (
                  <a
                    href={contactDiscordUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-discord px-6 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-discord"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Contacter l&apos;équipe sur Discord
                  </a>
                ) : null}

                {onExpired ? (
                  <button
                    type="button"
                    disabled={checking}
                    onClick={() => {
                      setChecking(true);
                      onExpired();
                      window.setTimeout(() => setChecking(false), 1200);
                    }}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/[0.14] bg-white/[0.04] px-5 text-sm font-medium text-foreground transition-colors duration-200 hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-4 w-4 text-muted-foreground ${checking ? "animate-spin" : ""}`}
                    />
                    Vérifier mon accès
                  </button>
                ) : null}

                {isAuthenticated && onSignOut ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/[0.12] bg-transparent px-5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:border-white/25 hover:text-foreground"
                  >
                    <LogOut className="h-4 w-4" />
                    Se déconnecter
                  </button>
                ) : null}
              </div>
            </div>

            {/* Right column: timepiece countdown dial or architectural restriction emblem */}
            <div className="flex flex-col items-center justify-center border-t border-white/[0.08] bg-white/[0.02] p-8 text-center sm:p-10 lg:border-l lg:border-t-0 lg:p-12">
              {isTimed && clock ? (
                <>
                  <div className="nx-liquid-glass-subtle relative grid h-[244px] w-[244px] place-items-center rounded-full p-2">
                    <svg
                      viewBox="0 0 220 220"
                      className="h-full w-full -rotate-90"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="nocturia-dial-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#fbbf24" />
                          <stop offset="100%" stopColor="#f43f5e" />
                        </linearGradient>
                      </defs>

                      {dialTicks.map((t) => (
                        <line
                          key={t.idx}
                          x1={110}
                          y1={t.isMajor ? 7 : 10}
                          x2={110}
                          y2={14}
                          stroke="currentColor"
                          strokeWidth={t.isMajor ? 1.4 : 0.8}
                          className={t.isMajor ? "text-foreground/28" : "text-foreground/12"}
                          transform={`rotate(${t.angle} 110 110)`}
                        />
                      ))}

                      <circle
                        cx="110"
                        cy="110"
                        r={DIAL_RADIUS}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="4"
                      />

                      <circle
                        cx="110"
                        cy="110"
                        r={DIAL_RADIUS}
                        fill="none"
                        stroke="url(#nocturia-dial-grad)"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={DIAL_CIRCUMFERENCE}
                        strokeDashoffset={strokeOffset}
                        className="transition-[stroke-dashoffset] duration-700 ease-out"
                      />
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                      <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                        Temps restant
                      </span>
                      <span className="mt-1 font-mono text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                        {clock}
                      </span>
                      <span className="mt-1.5 text-[11px] font-medium text-amber-300/90">
                        {durationLabel ?? "Temporaire"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-6 font-serif text-lg font-medium text-foreground">
                    {presentation.statusHeadline}
                  </p>
                  <p className="mt-2 max-w-[28ch] text-xs leading-relaxed text-muted-foreground">
                    {presentation.statusNote}
                  </p>
                </>
              ) : (
                <>
                  <div className="nx-liquid-glass-subtle grid h-28 w-28 place-items-center rounded-full text-rose-300">
                    {presentation.kind === "network" ? (
                      <WifiOff className="h-11 w-11" />
                    ) : (
                      <ShieldAlert className="h-11 w-11" />
                    )}
                  </div>
                  <p className="mt-6 font-serif text-xl font-medium text-foreground">
                    {presentation.statusHeadline}
                  </p>
                  <p className="mt-2.5 max-w-[28ch] text-xs leading-relaxed text-muted-foreground">
                    {presentation.statusNote}
                  </p>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
