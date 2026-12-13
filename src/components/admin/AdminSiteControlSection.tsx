import { Check, Loader2, Lock, Megaphone, ShieldAlert, Unlock } from "lucide-react";
import { REASON_LABELS, type ReasonType, type SiteStatusState } from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";

interface AdminSiteControlSectionProps {
  isFounder: boolean;
  siteStatus: SiteStatusState;
  savingSite: boolean;
  featureValues: Record<string, AdminFeatureValue>;
  onChangeSiteStatus: (next: SiteStatusState) => void;
  onSaveSiteStatus: () => void;
  onUpdateConfigPatch: (patch: Record<string, AdminFeatureValue>) => void;
}

export function AdminSiteControlSection({
  isFounder,
  siteStatus,
  savingSite,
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
              disabled={!isFounder}
              onClick={() => onChangeSiteStatus({ ...siteStatus, isLocked: !siteStatus.isLocked })}
              className={
                siteStatus.isLocked
                  ? "inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-500 px-3.5 text-xs font-semibold text-white disabled:opacity-40"
                  : "inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-semibold text-black disabled:opacity-40"
              }
            >
              {siteStatus.isLocked ? (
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
              onClick={onSaveSiteStatus}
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
              Préparez et pilotez les annonces globales depuis la configuration serveur (F251–F257).
            </p>
          </div>
          <button
            type="button"
            disabled={!isFounder}
            onClick={() => onUpdateConfigPatch({ comm_announcement_enabled: !announcementEnabled })}
            className={
              announcementEnabled
                ? "h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                : "h-8 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-300 hover:border-white/20 disabled:opacity-40"
            }
          >
            {announcementEnabled ? "Annonce activée" : "Activer l'annonce"}
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs text-zinc-400">
              Titre
              <input
                disabled={!isFounder}
                value={announcementTitle}
                onChange={(event) =>
                  onUpdateConfigPatch({ comm_announcement_title: event.target.value })
                }
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-3 text-xs text-white focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Message
              <input
                disabled={!isFounder}
                value={announcementBody}
                onChange={(event) =>
                  onUpdateConfigPatch({ comm_announcement_body: event.target.value })
                }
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
                <input
                  disabled={!isFounder}
                  value={announcementCtaLabel}
                  onChange={(event) =>
                    onUpdateConfigPatch({ comm_announcement_cta_label: event.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-white focus:outline-none disabled:opacity-50"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Lien CTA
                <input
                  disabled={!isFounder}
                  value={announcementCtaUrl}
                  onChange={(event) =>
                    onUpdateConfigPatch({ comm_announcement_cta_url: event.target.value })
                  }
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
    </div>
  );
}
