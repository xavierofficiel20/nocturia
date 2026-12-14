import { useEffect, useMemo, useState } from "react";
import { LogOut, MessageCircle, ShieldBan } from "lucide-react";
import {
  BLOCKED_CONTENT_COPY,
  CONTENT_SUSPENSION_DURATION_MS,
  splitSuspensionReasonDetails,
} from "@/lib/content-safety";

interface AccountSuspendedScreenProps {
  reason: string | null | undefined;
  funnyMessage?: string | null;
  expiresAt?: string | null;
  durationLabel?: string | null;
  bannedAt?: string | null;
  contactDiscordUrl?: string;
  isAuthenticated?: boolean;
  onSignOut?: () => void;
  onExpired?: () => void;
}

function formatClockDisplay(expiresAtIso: string, nowMs: number): {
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
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const DIAL_RADIUS = 88;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

export function AccountSuspendedScreen({
  reason,
  funnyMessage,
  expiresAt,
  durationLabel,
  bannedAt,
  contactDiscordUrl,
  isAuthenticated,
  onSignOut,
  onExpired,
}: AccountSuspendedScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  const parsedDetails = splitSuspensionReasonDetails(reason);
  const resolvedFunny = funnyMessage ?? parsedDetails.funnyMessage;
  const resolvedOfficial =
    parsedDetails.officialReason || BLOCKED_CONTENT_COPY.suspensionOfficialReason;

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

  return (
    <main
      role="alert"
      data-testid="account-suspended-screen"
      className="relative isolate grid min-h-screen place-items-center overflow-hidden bg-background px-4 py-10 sm:px-8 sm:py-16"
    >
      {/* Subtle nocturnal cinema ambiance */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 45% at 50% 0%, rgba(190, 62, 82, 0.12) 0%, rgba(18, 16, 24, 0) 70%), radial-gradient(45% 40% at 85% 95%, rgba(217, 155, 67, 0.07) 0%, rgba(18, 16, 24, 0) 72%)",
        }}
      />

      <section className="w-full max-w-[980px] overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#0e0f14]/95 shadow-[0_36px_110px_-32px_rgba(0,0,0,0.92)] backdrop-blur-xl animate-in fade-in duration-300">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-[1.28fr_0.82fr]">
          {/* Left column: editorial notice, pull quote, official record, actions */}
          <div className="flex flex-col justify-between p-7 sm:p-10 lg:p-12">
            <div>
              {/* Quiet unboxed brand + status kicker */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2 font-serif text-sm font-medium text-foreground">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-tr from-primary to-amber-300/90 shadow-[inset_-4px_-2px_0_0_#0e0f14]"
                  />
                  Nocturia
                </span>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span className="text-rose-300/90">
                  {expiresAt ? "Suspension temporaire" : "Accès suspendu"}
                </span>
              </div>

              <h1 className="mt-5 text-balance font-serif text-3xl font-medium leading-[1.08] tracking-tight text-foreground sm:text-4xl lg:text-[42px]">
                {expiresAt ? "Compte temporairement suspendu" : "Compte suspendu"}
              </h1>

              {/* Editorial Pull Quote — generous whitespace + hairline rules, zero nested cards */}
              {resolvedFunny ? (
                <figure className="mt-8 border-y border-white/[0.08] py-6">
                  <blockquote className="text-balance font-serif text-2xl italic leading-snug text-amber-100 sm:text-[26px]">
                    {`«\u202F${resolvedFunny}\u202F»`}
                  </blockquote>
                  <figcaption className="mt-2.5 text-xs text-muted-foreground">
                    Message de prévention · Équipe Nocturia
                  </figcaption>
                </figure>
              ) : null}

              {/* Clean museum-style metadata definition list */}
              <dl className="mt-7 divide-y divide-white/[0.06] text-sm">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                  <dt className="text-xs text-muted-foreground">Motif officiel</dt>
                  <dd className="font-medium text-foreground sm:text-right">{resolvedOfficial}</dd>
                </div>

                {expiresAt ? (
                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-xs text-muted-foreground">Durée de la mesure</dt>
                    <dd className="font-medium text-foreground tabular-nums sm:text-right">
                      {durationLabel ?? "1 heure"}
                    </dd>
                  </div>
                ) : null}

                {expiresAt ? (
                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-xs text-muted-foreground">Fin automatique</dt>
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
            </div>

            {/* Primary & secondary controls */}
            <div className="mt-8 flex flex-wrap items-center gap-3 pt-2">
              {contactDiscordUrl ? (
                <a
                  href={contactDiscordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-discord px-6 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-discord"
                >
                  <MessageCircle className="h-4 w-4" />
                  Contacter sur Discord
                </a>
              ) : null}
              {isAuthenticated && onSignOut ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/[0.12] bg-white/[0.03] px-5 text-sm font-medium text-foreground transition-colors duration-200 hover:border-white/25 hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
                >
                  <LogOut className="h-4 w-4 text-muted-foreground" />
                  Se déconnecter
                </button>
              ) : null}
            </div>
          </div>

          {/* Right column: visual focal anchor (precision editorial countdown dial) */}
          <div className="flex flex-col items-center justify-center border-t border-white/[0.07] bg-white/[0.018] p-8 text-center sm:p-10 lg:border-l lg:border-t-0 lg:p-12">
            {expiresAt && clock ? (
              <>
                <div className="relative grid h-[228px] w-[228px] place-items-center">
                  <svg
                    viewBox="0 0 220 220"
                    className="h-full w-full -rotate-90"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="nocturia-dial-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#f43f5e" />
                      </linearGradient>
                    </defs>

                    {/* Fine timepiece tick marks */}
                    {dialTicks.map((t) => (
                      <line
                        key={t.idx}
                        x1={110}
                        y1={t.isMajor ? 7 : 10}
                        x2={110}
                        y2={14}
                        stroke="currentColor"
                        strokeWidth={t.isMajor ? 1.4 : 0.8}
                        className={t.isMajor ? "text-white/25" : "text-white/10"}
                        transform={`rotate(${t.angle} 110 110)`}
                      />
                    ))}

                    {/* Background track */}
                    <circle
                      cx="110"
                      cy="110"
                      r={DIAL_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.07)"
                      strokeWidth="4"
                    />

                    {/* Live countdown arc */}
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

                  {/* Center readout */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                    <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                      Temps restant
                    </span>
                    <span className="mt-1 font-mono text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                      {clock}
                    </span>
                    <span className="mt-1.5 text-[11px] text-amber-200/80">
                      {durationLabel ?? "1 heure"}
                    </span>
                  </div>
                </div>

                <p className="mt-6 max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
                  Votre accès à Nocturia sera rétabli automatiquement à la fin du décompte.
                </p>
              </>
            ) : (
              <>
                <div className="grid h-24 w-24 place-items-center rounded-full border border-rose-400/25 bg-rose-500/[0.08] text-rose-300">
                  <ShieldBan className="h-10 w-10" />
                </div>
                <p className="mt-6 font-serif text-lg font-medium text-foreground">
                  Accès restreint
                </p>
                <p className="mt-2 max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
                  Si vous pensez qu'il s'agit d'une erreur, contactez notre équipe sur Discord.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
