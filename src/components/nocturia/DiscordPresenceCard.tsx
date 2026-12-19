import { useContext, useEffect, useState } from "react";
import { Check, ChevronDown, Copy, Download, Pause, Play, Terminal, Tv } from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { SettingSwitchRow } from "@/components/nocturia/SettingsControls";
import { AuthContext } from "@/lib/auth";
import { useThemePreferences } from "@/lib/theme";
import {
  buildDiscordRichPresenceActivity,
  DISCORD_PRESENCE_EVENT,
  formatPresenceElapsed,
  publishBrowserDiscordPresence,
  SAMPLE_DISCORD_PRESENCE_INPUT,
  type BrowserDiscordPresenceSnapshot,
  type DiscordPlaybackState,
} from "@/lib/discord-presence";
import { cn } from "@/lib/utils";

export interface DiscordPresenceCardProps {
  animeTitle: string;
  details: string;
  synopsis?: string | null | undefined;
  coverImage?: string | null | undefined;
  playbackState?: DiscordPlaybackState | undefined;
  elapsedSeconds?: number | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Aperçu fidèle d'une carte d'activité Discord Rich Presence ("Regarde Frieren").
 */
export function DiscordPresenceCard({
  animeTitle,
  details,
  synopsis,
  coverImage,
  playbackState = "playing",
  elapsedSeconds = 27,
  disabled = false,
  className,
}: DiscordPresenceCardProps) {
  const isPlaying = playbackState === "playing";
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverImage]);

  return (
    <div
      data-testid="discord-presence-card"
      data-presence-disabled={disabled ? "true" : "false"}
      className={cn(
        "relative overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#211c29] p-4 text-left shadow-[0_18px_42px_-20px_rgba(0,0,0,0.85)] transition-opacity duration-300",
        disabled && "opacity-45 saturate-50",
        className,
      )}
    >
      <p className="text-[13px] font-medium tracking-[-0.01em] text-[#e4e3ec]">
        Regarde {animeTitle}
      </p>

      <div className="mt-3 flex items-start gap-3.5">
        {/* Jaquette carrée + badge circulaire lecture/pause en bas à droite */}
        <div className="relative h-[84px] w-[84px] shrink-0">
          {coverImage && !imgFailed ? (
            <img
              src={coverImage}
              alt={animeTitle}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full rounded-[12px] object-cover ring-1 ring-white/10"
            />
          ) : (
            <div className="grid h-full w-full place-items-center rounded-[12px] bg-gradient-to-br from-[#3a2f52] via-[#2b233d] to-[#1c1728] ring-1 ring-white/10">
              <DiscordIcon className="h-8 w-8 text-white/75" />
            </div>
          )}

          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 -right-1.5 grid h-8 w-8 place-items-center rounded-full bg-[#211c29] shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
          >
            {isPlaying ? (
              <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
            ) : (
              <Pause className="h-3.5 w-3.5 fill-white text-white" />
            )}
          </span>
        </div>

        {/* Détails de l'épisode + synopsis 2 lignes + compteur vert */}
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="truncate text-[15px] font-bold leading-snug tracking-[-0.015em] text-white">
            {details}
          </p>

          {synopsis ? (
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-[1.38] text-[#cbc7d8]">
              {synopsis}
            </p>
          ) : null}

          <div className="mt-2 flex items-center gap-1.5 font-mono text-[13px] tabular-nums">
            <Tv
              className={cn("h-3.5 w-3.5 shrink-0", isPlaying ? "text-[#43b581]" : "text-white/45")}
            />
            <span className={cn(isPlaying ? "text-[#43b581]" : "text-white/55")}>
              {disabled
                ? "Désactivé"
                : isPlaying
                  ? formatPresenceElapsed(elapsedSeconds)
                  : "En pause"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const CINEMA_PANEL =
  "rounded-[26px] border border-white/11 bg-white/[0.045] p-6 backdrop-blur-xl shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)] sm:p-8";

export function DiscordRichPresenceSettingsPanel() {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const isAuthenticated = Boolean(authCtx?.isAuthenticated && user);
  const signInWithDiscord = authCtx?.signInWithDiscord ?? (() => {});
  const { preferences, setDiscordRichPresence, setDiscordRichPresenceShowSynopsis } =
    useThemePreferences();

  const [liveSnapshot, setLiveSnapshot] = useState<BrowserDiscordPresenceSnapshot | null>(() => {
    if (typeof window === "undefined") return null;
    return window.__NOCTURIA_PRESENCE__ ?? null;
  });
  const [previewTick, setPreviewTick] = useState(0);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [syncToken, setSyncToken] = useState<string | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [copiedCommand, setCopiedCommand] = useState(false);

  // Écoute les mises à jour en direct si un épisode est déjà en cours de lecture
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPresence = (event: Event) => {
      const custom = event as CustomEvent<BrowserDiscordPresenceSnapshot | null>;
      setLiveSnapshot(custom.detail ?? null);
    };
    window.addEventListener(DISCORD_PRESENCE_EVENT, onPresence);
    return () => window.removeEventListener(DISCORD_PRESENCE_EVENT, onPresence);
  }, []);

  // Fait avancer doucement le compteur d'aperçu quand la Rich Presence est active
  useEffect(() => {
    if (!preferences.discordRichPresence) return;
    const id = window.setInterval(() => {
      setPreviewTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [preferences.discordRichPresence]);

  const handleTogglePresence = (enabled: boolean) => {
    setDiscordRichPresence(enabled);
    if (!enabled) {
      publishBrowserDiscordPresence(null);
      if (isAuthenticated) {
        void fetch("/api/discord/presence", {
          method: "DELETE",
          credentials: "include",
          headers: { "X-Requested-With": "Nocturia-Client" },
        }).catch(() => {
          // ignore network errors
        });
      }
    }
  };

  const handleGenerateToken = async () => {
    setTokenLoading(true);
    setTokenError(null);
    try {
      const res = await fetch("/api/discord/presence/token", {
        method: "POST",
        credentials: "include",
        headers: { "X-Requested-With": "Nocturia-Client" },
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        setTokenError(data.error ?? "Impossible de générer le jeton Discord.");
        return;
      }
      setSyncToken(data.token);
    } catch {
      setTokenError("Erreur réseau lors de la génération du jeton.");
    } finally {
      setTokenLoading(false);
    }
  };

  const launchCommand = syncToken ? `node nocturia-discord-rpc.mjs "${syncToken}"` : "";

  const handleCopyCommand = async () => {
    if (!launchCommand) return;
    try {
      await navigator.clipboard.writeText(launchCommand);
      setCopiedCommand(true);
      window.setTimeout(() => setCopiedCommand(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const previewActivity =
    liveSnapshot?.active && liveSnapshot.activity
      ? liveSnapshot.activity
      : buildDiscordRichPresenceActivity({
          ...SAMPLE_DISCORD_PRESENCE_INPUT,
          showSynopsis: preferences.discordRichPresenceShowSynopsis,
          progressSeconds: (SAMPLE_DISCORD_PRESENCE_INPUT.progressSeconds ?? 27) + previewTick,
        });

  const previewElapsed =
    liveSnapshot?.active && typeof liveSnapshot.progressSeconds === "number"
      ? liveSnapshot.progressSeconds + previewTick
      : (SAMPLE_DISCORD_PRESENCE_INPUT.progressSeconds ?? 27) + previewTick;

  const previewSynopsis = preferences.discordRichPresenceShowSynopsis
    ? (previewActivity.state ?? null)
    : null;

  return (
    <section
      aria-labelledby="discord-rich-presence-heading"
      data-testid="settings-discord-presence-panel"
      className={cn(CINEMA_PANEL, "space-y-6")}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#5865f2]/35 bg-[#5865f2]/18 text-[#9aa5ff]">
            <DiscordIcon className="h-5 w-5" />
          </span>
          <div>
            <h2
              id="discord-rich-presence-heading"
              className="font-display text-xl font-bold tracking-[-0.02em] text-white"
            >
              Discord Rich Presence
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              Affiche automatiquement l&apos;animé et l&apos;épisode que tu regardes sur ton profil
              Discord lorsque ton compte Discord est connecté.
            </p>
          </div>
        </div>

        <p
          className={cn(
            "pt-1 font-mono text-xs",
            !preferences.discordRichPresence
              ? "text-white/45"
              : isAuthenticated
                ? "text-emerald-300"
                : "text-white/60",
          )}
        >
          {!preferences.discordRichPresence
            ? "Désactivée"
            : isAuthenticated
              ? `Prête · ${user?.globalName ?? user?.discordUsername ?? "Discord"}`
              : "Connexion Discord requise"}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,460px)]">
        <div className="space-y-4">
          <div className="divide-y divide-white/[0.07]">
            <SettingSwitchRow
              title="Afficher sur mon profil Discord"
              description="Partage l'animé, la saison, l'épisode et le temps écoulé sur ton profil Discord pendant la lecture."
              checked={preferences.discordRichPresence}
              onCheckedChange={handleTogglePresence}
            />
            <SettingSwitchRow
              title="Afficher le synopsis de l'épisode"
              description="Ajoute un court résumé de l'épisode sous le titre dans ta carte d'activité Discord."
              checked={preferences.discordRichPresenceShowSynopsis}
              onCheckedChange={setDiscordRichPresenceShowSynopsis}
            />
          </div>

          {!isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#5865f2]/25 bg-[#5865f2]/[0.09] px-4 py-3.5">
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-white/80">
                Connecte ton compte Discord pour activer automatiquement ta Rich Presence dès que tu
                lances un épisode.
              </p>
              <button
                type="button"
                onClick={signInWithDiscord}
                className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#5865f2] px-4 text-xs font-semibold text-white transition-all hover:bg-[#4752c4] active:scale-[0.98]"
              >
                <DiscordIcon className="h-3.5 w-3.5" />
                Connecter Discord
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-black/20">
              <button
                type="button"
                onClick={() => setBridgeOpen((o) => !o)}
                aria-expanded={bridgeOpen}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium text-white/85 transition-colors hover:text-white"
              >
                <span className="flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 text-[#9aa5ff]" />
                  Synchroniser avec Discord Desktop (pont RPC local)
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-white/55 transition-transform duration-200",
                    bridgeOpen && "rotate-180",
                  )}
                />
              </button>

              {bridgeOpen ? (
                <div className="space-y-3 border-t border-white/[0.08] px-4 py-3.5 text-xs text-white/70">
                  <p className="leading-relaxed">
                    Discord exige un pont local sur ton ordinateur pour mettre à jour ton statut
                    d&apos;activité en temps réel. Télécharge le script léger (aucune dépendance) et
                    lance-le avec ton jeton personnel :
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/api/discord/presence/companion.mjs"
                      download="nocturia-discord-rpc.mjs"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.06] px-3.5 text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.12]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Télécharger le pont (.mjs)
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleGenerateToken()}
                      disabled={tokenLoading}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f5f0e6] px-3.5 text-xs font-semibold text-[#111318] transition-all hover:bg-white disabled:opacity-50"
                    >
                      {tokenLoading
                        ? "Génération…"
                        : syncToken
                          ? "Régénérer le jeton"
                          : "Obtenir ma commande"}
                    </button>
                  </div>

                  {tokenError ? <p className="text-rose-300">{tokenError}</p> : null}

                  {launchCommand ? (
                    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/45 p-2.5">
                      <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-emerald-300">
                        {launchCommand}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyCommand()}
                        aria-label="Copier la commande du pont Discord"
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/14 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white/85 hover:bg-white/[0.14]"
                      >
                        {copiedCommand ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedCommand ? "Copié" : "Copier"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Aperçu en direct de la carte Discord */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-white/55">
            <span className="font-medium text-white/75">Aperçu sur ton profil Discord</span>
            <span className="font-mono">
              {liveSnapshot?.active ? "En direct" : "Exemple · Frieren"}
            </span>
          </div>
          <DiscordPresenceCard
            animeTitle={previewActivity.name}
            details={previewActivity.details}
            synopsis={previewSynopsis}
            coverImage={previewActivity.assets.large_image ?? null}
            playbackState={liveSnapshot?.active ? liveSnapshot.playbackState : "playing"}
            elapsedSeconds={previewElapsed}
            disabled={!preferences.discordRichPresence}
          />
        </div>
      </div>
    </section>
  );
}
