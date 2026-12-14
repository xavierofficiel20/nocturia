import { useEffect, useState } from "react";
import { Clock, ShieldAlert } from "lucide-react";
import {
  BLOCKED_CONTENT_COPY,
  formatSuspensionCountdown,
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
  const countdown = expiresAt ? formatSuspensionCountdown(expiresAt, nowMs) : null;

  return (
    <main
      role="alert"
      data-testid="account-suspended-screen"
      className="grid min-h-screen place-items-center bg-background px-5 py-12"
    >
      <section className="w-full max-w-xl rounded-3xl border border-red-500/25 bg-[#111216] p-7 text-center shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9)] sm:p-10">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-red-500/30 bg-red-500/12 text-red-400">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-red-300/90">
          Modération · Suspension automatique
        </p>

        <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          {expiresAt ? "Compte temporairement suspendu" : "Compte suspendu"}
        </h1>

        {resolvedFunny ? (
          <div className="mt-6 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] px-5 py-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-300/85">
              Message de prévention
            </p>
            <p className="mt-1.5 text-base font-semibold text-amber-100 sm:text-lg">
              « {resolvedFunny} »
            </p>
          </div>
        ) : null}

        <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 text-left">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            Motif officiel
          </p>
          <p className="mt-1 text-sm font-medium text-foreground">{resolvedOfficial}</p>
        </div>

        {expiresAt ? (
          <div className="mt-4 rounded-2xl border border-red-400/20 bg-red-500/[0.06] px-5 py-4 text-center">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-red-200">
              <Clock className="h-4 w-4 text-red-300" />
              <span>
                Durée : {durationLabel ?? "1 heure"} · Temps restant :{" "}
                <span className="font-mono text-sm font-bold text-foreground tabular-nums">
                  {countdown}
                </span>
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Fin automatique prévue le {new Date(expiresAt).toLocaleString("fr-FR")}
            </p>
          </div>
        ) : null}

        {bannedAt ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Décision enregistrée le {new Date(bannedAt).toLocaleString("fr-FR")}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {contactDiscordUrl ? (
            <a
              href={contactDiscordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-discord px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
            >
              Contacter sur Discord
            </a>
          ) : null}
          {isAuthenticated && onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
            >
              Se déconnecter
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}
