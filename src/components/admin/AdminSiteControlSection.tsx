import { Check, Loader2, Lock, Megaphone, ShieldAlert, Unlock } from "lucide-react";
import { REASON_LABELS, type ReasonType, type SiteStatusState } from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";
import { BufferedTextInput } from "./AdminBufferedInputs";

interface AdminSiteControlSectionProps {
  isFounder: boolean;
  siteStatus: SiteStatusState;
  savingSite: boolean;
  saveStatus?: "idle" | "saving" | "saved" | "error" | undefined;
  storage?: "supabase" | "memory" | undefined;
  storageError?: string | null | undefined;
  featureValues: Record<string, AdminFeatureValue>;
  onChangeSiteStatus: (next: SiteStatusState) => void;
  onSaveSiteStatus: (override?: Partial<SiteStatusState>) => void;
  onUpdateConfigPatch: (patch: Record<string, AdminFeatureValue>) => void;
}

export function AdminSiteControlSection({
  isFounder,
  siteStatus,
  savingSite,
  saveStatus = "idle",
  storage = "memory",
  storageError,
  featureValues,
  onChangeSiteStatus,
  onSaveSiteStatus,
  onUpdateConfigPatch,
}: AdminSiteControlSectionProps) {
  const announcementEnabled = Boolean(featureValues["comm_announcement_enabled"]);
  const announcementTitle = String(featureValues["comm_announcement_title"] ?? "");
  const announcementBody = String(featureValues["comm_announcement_body"] ?? "");
  const announcementSeverity = String(featureValues["comm_announcement_severity"] ?? "info");
  const announcementCtaLabel = String(featureValues["comm_announcement_cta_label"] ?? "");
  const announcementCtaUrl = String(featureValues["comm_announcement_cta_url"] ?? "");

  const quickSiteToggles: Array<{
    key: string;
    label: string;
    description: string;
  }> = [
    {
      key: "site_enable_info_banner",
      label: "Bandeau d'information projet",
      description: "Affiche l'encart indépendant en bas d'écran sur le site.",
    },
    {
      key: "site_enable_christmas_snow",
      label: "Effet saisonnier neige",
      description: "Active immédiatement les flocons sur les pages publiques.",
    },
    {
      key: "site_enable_ambient_music",
      label: "Lecteur musique d'ambiance",
      description: "Rend le contrôle audio d'ambiance disponible sur le site.",
    },
    {
      key: "site_enable_cinema_intro",
      label: "Animation d'entrée cinéma",
      description: "Active l'ouverture animée à la première arrivée.",
    },
    {
      key: "ai_enabled_global",
      label: "Assistant IA Nocturia (/ia)",
      description: "Active ou met en pause l'accès global à l'IA.",
    },
    {
      key: "ai_companion_widget_enabled",
      label: "Widget Compagnon IA flottant",
      description: "Affiche la carte compagnon IA sur les pages publiques.",
    },
    {
      key: "catalog_enable_games_page",
      label: "Espace Mini-jeux (/jeux)",
      description: "Autorise l'accès à la page des mini-jeux animés.",
    },
    {
      key: "site_enable_global_shortcuts",
      label: "Raccourcis clavier globaux",
      description: "Active les raccourcis clavier Shift+… sur le site.",
    },
  ];

  const severityStyles: Record<string, string> = {
    info: "border-sky-400/25 bg-sky-400/[0.08] text-sky-200",
    success: "border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-200",
    warning: "border-amber-400/25 bg-amber-400/[0.08] text-amber-200",
    critical: "border-red-500/30 bg-red-500/[0.1] text-red-200",
  };

  return (
    <div className="space-y-6">
      {!isFounder ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Mode consultation : seul un Fondateur peut verrouiller le site ou publier une annonce
            globale.
          </span>
        </div>
      ) : null}

      {storage === "memory" && storageError && storageError !== "Supabase non configuré" ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/[0.08] px-4 py-3 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Mode mémoire uniquement : l&apos;écriture vers la table{" "}
            <code className="font-mono">admin_config</code> sur Supabase a échoué ({storageError}).
            Les réglages restent actifs tant que le serveur tourne.
          </span>
        </div>
      ) : null}

      {/* Studio Verrouillage Site */}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Contrôle d&apos;accès public</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Verrouille immédiatement l&apos;accès public. Les comptes Fondateur conservent
                l&apos;accès complet.
              </p>
            </div>
            <button
              type="button"
              disabled={!isFounder || savingSite}
              onClick={() => onSaveSiteStatus({ isLocked: !siteStatus.isLocked })}
              className={
                siteStatus.isLocked
                  ? "inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-500 px-3.5 text-xs font-semibold text-white disabled:opacity-40"
                  : "inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-semibold text-black disabled:opacity-40"
              }
            >
              {savingSite ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : siteStatus.isLocked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
              <span>{siteStatus.isLocked ? "Site verrouillé" : "Site ouvert"}</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {(Object.keys(REASON_LABELS) as ReasonType[]).map((type) => (
              <button
                key={type}
                type="button"
                disabled={!isFounder}
                onClick={() => onChangeSiteStatus({ ...siteStatus, reasonType: type })}
                className={
                  siteStatus.reasonType === type
                    ? "rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                    : "rounded-md border border-white/[0.09] px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.04] disabled:opacity-40"
                }
              >
                {REASON_LABELS[type]}
              </button>
            ))}
          </div>

          <label className="mt-4 block text-xs text-zinc-400">
            Titre affiché aux visiteurs
            <input
              disabled={!isFounder}
              value={siteStatus.reasonTitle}
              onChange={(event) =>
                onChangeSiteStatus({ ...siteStatus, reasonTitle: event.target.value })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-3 text-sm text-white focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </label>

          <label className="mt-4 block text-xs text-zinc-400">
            Message d&apos;information
            <textarea
              disabled={!isFounder}
              value={siteStatus.reasonMessage}
              onChange={(event) =>
                onChangeSiteStatus({ ...siteStatus, reasonMessage: event.target.value })
              }
              className="mt-1.5 min-h-24 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] p-3 text-sm text-white focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </label>

          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[11px] text-zinc-500">
              Synchronisé avec la table <code className="font-mono">site_status</code>.
            </span>
            <button
              type="button"
              disabled={!isFounder || savingSite}
              onClick={() => onSaveSiteStatus()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {savingSite ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>Enregistrer le statut</span>
            </button>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0d0d13] p-5">
          <div>
            <p className="font-mono text-[11px] tracking-wider text-zinc-500 uppercase">
              Aperçu écran visiteur
            </p>
            <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#101016] p-6 text-center">
              <span className="inline-block font-mono text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                {REASON_LABELS[siteStatus.reasonType]}
              </span>
              <h3 className="mt-3 text-lg font-bold text-white">
                {siteStatus.reasonTitle || "Site en maintenance"}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                {siteStatus.reasonMessage || "Nocturia est temporairement indisponible."}
              </p>
              <div className="mt-5 inline-flex rounded-lg bg-[#5865F2] px-4 py-2 text-xs font-semibold text-white">
                Rejoindre le Discord
              </div>
            </div>
          </div>
          <p className="mt-4 text-[11px] text-zinc-500">
            État actuel : {siteStatus.isLocked ? "Verrouillé (visiteurs bloqués)" : "Ouvert à tous"}
            .
          </p>
        </section>
      </div>

      {/* Studio Annonce globale */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Megaphone className="h-4 w-4 text-primary" />
              <span>Bandeau d&apos;annonce communautaire</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Affiché immédiatement en haut du site public dès son activation (F251–F257).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-400">
              {saveStatus === "saving"
                ? "Enregistrement…"
                : saveStatus === "saved"
                  ? "Enregistré"
                  : saveStatus === "error"
                    ? "Erreur"
                    : ""}
            </span>
            <button
              type="button"
              disabled={!isFounder}
              onClick={() =>
                onUpdateConfigPatch({ comm_announcement_enabled: !announcementEnabled })
              }
              className={
                announcementEnabled
                  ? "h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                  : "h-8 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-300 hover:border-white/20 disabled:opacity-40"
              }
            >
              {announcementEnabled ? "Annonce activée" : "Activer l'annonce"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs text-zinc-400">
              Titre
              <BufferedTextInput
                disabled={!isFounder}
                value={announcementTitle}
                onCommit={(next) => onUpdateConfigPatch({ comm_announcement_title: next })}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-3 text-xs text-white focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Message
              <BufferedTextInput
                disabled={!isFounder}
                value={announcementBody}
                onCommit={(next) => onUpdateConfigPatch({ comm_announcement_body: next })}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-3 text-xs text-white focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-xs text-zinc-400">
                Niveau
                <select
                  disabled={!isFounder}
                  value={announcementSeverity}
                  onChange={(event) =>
                    onUpdateConfigPatch({ comm_announcement_severity: event.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2 text-xs text-white focus:outline-none disabled:opacity-50"
                >
                  <option value="info">Information</option>
                  <option value="success">Nouveauté</option>
                  <option value="warning">Avertissement</option>
                  <option value="critical">Urgent</option>
                </select>
              </label>
              <label className="block text-xs text-zinc-400">
                Bouton
                <BufferedTextInput
                  disabled={!isFounder}
                  value={announcementCtaLabel}
                  onCommit={(next) => onUpdateConfigPatch({ comm_announcement_cta_label: next })}
                  className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-white focus:outline-none disabled:opacity-50"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Lien CTA
                <BufferedTextInput
                  disabled={!isFounder}
                  value={announcementCtaUrl}
                  onCommit={(next) => onUpdateConfigPatch({ comm_announcement_cta_url: next })}
                  className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-white focus:outline-none disabled:opacity-50"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-white/[0.07] bg-[#0b0b10] p-4">
            <p className="mb-3 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
              Prévisualisation bandeau
            </p>
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
                severityStyles[announcementSeverity] ?? severityStyles["info"]
              }`}
            >
              <div>
                <p className="font-semibold">{announcementTitle || "Titre de l'annonce"}</p>
                <p className="mt-0.5 opacity-85">
                  {announcementBody || "Contenu du message communautaire."}
                </p>
              </div>
              {announcementCtaLabel ? (
                <span className="shrink-0 font-semibold underline underline-offset-4">
                  {announcementCtaLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Interrupteurs rapides du fonctionnement public du site */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Comportement en direct du site public
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Chaque changement ci-dessous est enregistré immédiatement et appliqué dès le retour sur
            le site.
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {quickSiteToggles.map((item) => {
            const enabled = Boolean(featureValues[item.key]);
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0b0b10] px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{item.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  disabled={!isFounder}
                  onClick={() => onUpdateConfigPatch({ [item.key]: !enabled })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    enabled ? "border-primary/60 bg-primary" : "border-white/[0.14] bg-white/[0.06]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      enabled ? "translate-x-5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
