import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  Gamepad2,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Music,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Undo2,
  Unlock,
  X,
} from "lucide-react";
import type { AdminFeatureValue, AdminRole } from "@/lib/admin-features";
import {
  formatNum,
  formatRelative,
  roleLabel,
  type AdminUiMode,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AnalyticsPayload,
  type HealthPayload,
  type ModerationBotStatePayload,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";
import { AdminModeSwitchButton } from "./AdminModeSwitchButton";

interface AdminSimpleInterfaceProps {
  mode: AdminUiMode;
  onToggleMode: () => void;
  onOpenExpertWorkspace: (workspace: AdminWorkspaceId) => void;
  currentUser: {
    id: string;
    username: string;
    avatar: string | null;
    role: AdminRole;
  };
  isFounder: boolean;
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  health: HealthPayload | null;
  users: AdminUserRow[];
  moderation: ModerationBotStatePayload | null;
  siteStatus: SiteStatusState;
  featureValues: Record<string, AdminFeatureValue>;
  loading: boolean;
  savingSite: boolean;
  scanningModeration: boolean;
  busyAlertId: string | null;
  onRefreshAll: () => void;
  onToggleSiteLock: (nextLocked: boolean) => void;
  onUpdateConfigPatch: (patch: Record<string, AdminFeatureValue>) => void;
  onToggleModerationBot: (enabled: boolean) => void;
  onResolveAlert: (alertId: string, action: "resolve" | "false_positive") => void;
  onRequestBanUser: (user: AdminUserRow) => void;
  onUnbanUser: (discordId: string) => void;
  onSignOut: () => void;
}

export function AdminSimpleInterface({
  mode,
  onToggleMode,
  onOpenExpertWorkspace,
  currentUser,
  isFounder,
  stats,
  analytics,
  health,
  users,
  moderation,
  siteStatus,
  featureValues,
  loading,
  savingSite,
  scanningModeration,
  busyAlertId,
  onRefreshAll,
  onToggleSiteLock,
  onUpdateConfigPatch,
  onToggleModerationBot,
  onResolveAlert,
  onRequestBanUser,
  onUnbanUser,
  onSignOut,
}: AdminSimpleInterfaceProps) {
  const [memberQuery, setMemberQuery] = useState("");
  const [onlyBanned, setOnlyBanned] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState(() =>
    String(featureValues["comm_announcement_body"] ?? ""),
  );

  const announcementEnabled = Boolean(featureValues["comm_announcement_enabled"]);
  const currentAnnouncementBody = String(featureValues["comm_announcement_body"] ?? "");

  const unreadAlerts = useMemo(
    () => (moderation?.alerts ?? []).filter((a) => a.status === "active"),
    [moderation],
  );
  const unreadCount = moderation?.stats?.unreadAlerts ?? unreadAlerts.length;

  const totalServices = health ? health.services.length + 1 : 0;
  const onlineServices = health
    ? health.services.filter((s) => s.ok).length + (health.database.ok ? 1 : 0)
    : 0;
  const offlineCount = Math.max(0, totalServices - onlineServices);

  const bannedCount = useMemo(
    () => stats?.counts.banned ?? users.filter((u) => u.isBanned).length,
    [stats, users],
  );

  const topAnime = analytics?.topWatchedAnime?.[0];

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (onlyBanned && !u.isBanned) return false;
        if (!q) return true;
        return u.username.toLowerCase().includes(q) || u.discordId.includes(q);
      })
      .sort((a, b) => {
        if (a.isBanned !== b.isBanned && onlyBanned) return a.isBanned ? -1 : 1;
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 6);
  }, [users, memberQuery, onlyBanned]);

  const canModerateMember = (target: AdminUserRow) => {
    if (target.isOwner) return false;
    if (target.discordId === currentUser.id) return false;
    if (!isFounder && target.role !== "user") return false;
    return true;
  };

  const statusBanner = useMemo(() => {
    if (siteStatus.isLocked) {
      return {
        tone: "amber" as const,
        dot: "bg-amber-400",
        badge: "Maintenance active",
        title: "Le site est actuellement fermé aux visiteurs",
        subtitle:
          siteStatus.reasonMessage ||
          "Seuls les administrateurs peuvent naviguer sur Nocturia tant que le verrouillage est actif.",
      };
    }
    if (unreadCount > 0) {
      return {
        tone: "red" as const,
        dot: "bg-red-400",
        badge: `${unreadCount} alerte${unreadCount > 1 ? "s" : ""} à vérifier`,
        title: "Une vérification rapide est recommandée",
        subtitle: "Le bot de protection a signalé un ou plusieurs comptes à contrôler ci-dessous.",
      };
    }
    if (totalServices > 0 && offlineCount > 0) {
      return {
        tone: "amber" as const,
        dot: "bg-amber-400",
        badge: `${onlineServices}/${totalServices} services actifs`,
        title: "Le site est ouvert, un service externe répond lentement",
        subtitle:
          "La navigation reste disponible, mais une source externe ou la base de données signale un ralentissement.",
      };
    }
    return {
      tone: "emerald" as const,
      dot: "bg-emerald-400",
      badge: "Opérationnel",
      title: "Tout fonctionne parfaitement",
      subtitle:
        "Nocturia est ouvert au public, les services répondent normalement et aucune alerte n'est en attente.",
    };
  }, [siteStatus, unreadCount, totalServices, offlineCount, onlineServices]);

  const essentialSwitches = [
    {
      id: "simple-switch-ai",
      label: "Assistant IA",
      hint: "Discussion & conseils animés sur /ia",
      icon: Sparkles,
      enabled: featureValues["ai_enabled_global"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          ai_enabled_global: !(featureValues["ai_enabled_global"] !== false),
        }),
    },
    {
      id: "simple-switch-bot",
      label: "Protection auto",
      hint: "Détection automatique des comptes abusifs",
      icon: Bot,
      enabled: moderation?.config?.enabled ?? true,
      disabled: !isFounder,
      onToggle: () => onToggleModerationBot(!(moderation?.config?.enabled ?? true)),
    },
    {
      id: "simple-switch-games",
      label: "Espace Mini-jeux",
      hint: "Accès public aux jeux sur /jeux",
      icon: Gamepad2,
      enabled: featureValues["catalog_enable_games_page"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          catalog_enable_games_page: !(featureValues["catalog_enable_games_page"] !== false),
        }),
    },
    {
      id: "simple-switch-music",
      label: "Musique d'ambiance",
      hint: "Lecteur audio calme sur le site",
      icon: Music,
      enabled: featureValues["site_enable_ambient_music"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          site_enable_ambient_music: !(featureValues["site_enable_ambient_music"] !== false),
        }),
    },
  ];

  const handlePublishAnnouncement = () => {
    const text = (announcementDraft || currentAnnouncementBody).trim();
    if (!text) return;
    onUpdateConfigPatch({
      comm_announcement_title: "Information Nocturia",
      comm_announcement_body: text,
      comm_announcement_severity: "info",
      comm_announcement_enabled: true,
    });
  };

  const handleHideAnnouncement = () => {
    onUpdateConfigPatch({ comm_announcement_enabled: false });
  };

  return (
    <div
      data-testid="admin-simple-view"
      className="nx-admin-simple-canvas min-h-screen text-zinc-100"
    >
      {/* Barre supérieure minimaliste */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#08080b]/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              id="admin-simple-back-link"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
              title="Retourner sur le site Nocturia"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Site</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-primary">
                <Shield className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-white">
                  Nocturia Admin
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  {currentUser.username} · {roleLabel(currentUser.role)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <AdminModeSwitchButton mode={mode} onToggle={onToggleMode} />

            <button
              id="admin-simple-refresh-btn"
              type="button"
              onClick={onRefreshAll}
              disabled={loading || scanningModeration}
              aria-label="Actualiser les données"
              title="Actualiser"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              id="admin-simple-signout-btn"
              type="button"
              onClick={onSignOut}
              aria-label="Se déconnecter"
              title="Se déconnecter"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.02] text-zinc-400 transition-colors hover:border-red-500/30 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {/* 1. Grand Verdict Santé Humain */}
        <section
          aria-label="État général du site"
          className="nx-admin-simple-card rounded-3xl p-6 sm:p-8"
        >
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300">
                <span className={`h-2.5 w-2.5 rounded-full ${statusBanner.dot}`} />
                <span>{statusBanner.badge}</span>
                {totalServices > 0 ? (
                  <span className="text-zinc-500">
                    · {onlineServices}/{totalServices} services en ligne
                  </span>
                ) : null}
              </div>

              <h1 className="nx-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {statusBanner.title}
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-zinc-400">
                {statusBanner.subtitle}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {isFounder ? (
                <button
                  id="admin-simple-lock-toggle"
                  type="button"
                  disabled={savingSite}
                  onClick={() => onToggleSiteLock(!siteStatus.isLocked)}
                  className={
                    siteStatus.isLocked
                      ? "inline-flex h-11 items-center gap-2 rounded-2xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50"
                      : "inline-flex h-11 items-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.05] px-5 text-sm font-medium text-white transition-colors hover:bg-white/[0.1] disabled:opacity-50"
                  }
                >
                  {savingSite ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : siteStatus.isLocked ? (
                    <Unlock className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  <span>{siteStatus.isLocked ? "Rouvrir le site" : "Mettre en maintenance"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRefreshAll}
                  disabled={loading}
                  className="inline-flex h-11 items-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Vérifier l&apos;état</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Chiffres Essentiels intégrés sans surcharge */}
          <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-6 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/[0.025] px-4 py-3.5">
              <p className="text-xs text-zinc-400">Membres inscrits</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                {loading && !stats ? "…" : formatNum(stats?.counts.users ?? users.length)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                +{formatNum(stats?.counts.new7d)} cette semaine
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.025] px-4 py-3.5">
              <p className="text-xs text-zinc-400">Visiteurs (24 h)</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                {loading && !stats ? "…" : formatNum(stats?.counts.active24h)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {stats?.derived.active24hRatePct ?? 0} % des membres
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.025] px-4 py-3.5">
              <p className="text-xs text-zinc-400">Épisodes lancés</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                {loading && !stats ? "…" : formatNum(stats?.counts.history, true)}
              </p>
              <p className="mt-1 truncate text-[11px] text-zinc-500">
                {topAnime ? `N°1 : ${topAnime.title}` : "Catalogue actif"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setOnlyBanned((prev) => !prev)}
              className={`rounded-2xl px-4 py-3.5 text-left transition-colors ${
                onlyBanned
                  ? "bg-red-500/15 ring-1 ring-red-400/40"
                  : "bg-white/[0.025] hover:bg-white/[0.05]"
              }`}
            >
              <p className="text-xs text-zinc-400">Suspendus</p>
              <p
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums sm:text-3xl ${
                  bannedCount > 0 ? "text-red-400" : "text-emerald-400"
                }`}
              >
                {loading && !stats ? "…" : formatNum(bannedCount)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {onlyBanned ? "Filtre actif ↓" : "Cliquer pour voir"}
              </p>
            </button>
          </div>
        </section>

        {/* 2. Alertes à traiter immédiatement (affiché uniquement s'il y en a) */}
        {unreadAlerts.length > 0 ? (
          <section
            aria-label="Alertes à vérifier"
            className="rounded-3xl border border-red-500/25 bg-red-500/[0.06] p-6"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-red-400" />
              <h2 className="text-base font-semibold text-white">
                {unreadAlerts.length} alerte{unreadAlerts.length > 1 ? "s" : ""} à traiter
              </h2>
            </div>
            <ul className="mt-4 divide-y divide-white/[0.08]">
              {unreadAlerts.slice(0, 3).map((alert) => {
                const isBusy = busyAlertId === alert.id;
                return (
                  <li
                    key={alert.id}
                    className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{alert.username}</p>
                      <p className="mt-0.5 text-xs text-red-200/80">{alert.summary}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onResolveAlert(alert.id, "false_positive")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.15] bg-black/30 px-3 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Réactiver le compte</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onResolveAlert(alert.id, "resolve")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Classer l&apos;alerte</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {/* 3. Grille 2 colonnes : Réglages essentiels & Annonce rapide */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Interrupteurs essentiels */}
          <section
            aria-label="Fonctions principales"
            className="nx-admin-simple-card rounded-3xl p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">Fonctions du site</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Activez ou coupez une fonction en un clic
                </p>
              </div>
              {!isFounder ? (
                <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-400">
                  Lecture seule
                </span>
              ) : null}
            </div>

            <div className="mt-5 space-y-2.5">
              {essentialSwitches.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.025] px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                          item.enabled
                            ? "bg-primary/15 text-primary"
                            : "bg-white/[0.05] text-zinc-500"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{item.label}</p>
                        <p className="truncate text-xs text-zinc-500">{item.hint}</p>
                      </div>
                    </div>

                    <button
                      id={item.id}
                      type="button"
                      role="switch"
                      aria-checked={item.enabled}
                      aria-label={item.label}
                      disabled={item.disabled}
                      onClick={item.onToggle}
                      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        item.enabled
                          ? "border-primary/60 bg-primary"
                          : "border-white/[0.14] bg-white/[0.07]"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          item.enabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Message d'annonce rapide */}
          <section
            aria-label="Message d'annonce sur le site"
            className="nx-admin-simple-card flex flex-col justify-between rounded-3xl p-6"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-white">Message aux visiteurs</h2>
                    <p className="text-xs text-zinc-400">
                      Bandeau affiché tout en haut de Nocturia
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    announcementEnabled
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-white/[0.06] text-zinc-400"
                  }`}
                >
                  {announcementEnabled ? "Affiché" : "Masqué"}
                </span>
              </div>

              <textarea
                id="admin-simple-announcement-input"
                disabled={!isFounder}
                value={announcementDraft}
                onChange={(e) => setAnnouncementDraft(e.target.value)}
                placeholder="Ex : Nouveaux épisodes de la saison disponibles ce soir à 21h !"
                className="mt-5 min-h-[118px] w-full rounded-2xl border border-white/[0.09] bg-[#0b0b10] p-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {announcementEnabled ? (
                <button
                  id="admin-simple-hide-announcement"
                  type="button"
                  disabled={!isFounder}
                  onClick={handleHideAnnouncement}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Retirer du site</span>
                </button>
              ) : null}
              <button
                id="admin-simple-publish-announcement"
                type="button"
                disabled={!isFounder || !(announcementDraft || currentAnnouncementBody).trim()}
                onClick={handlePublishAnnouncement}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{announcementEnabled ? "Mettre à jour" : "Afficher sur le site"}</span>
              </button>
            </div>
          </section>
        </div>

        {/* 4. Recherche & Modération Membre Express */}
        <section
          aria-label="Membres et modération rapide"
          className="nx-admin-simple-card rounded-3xl p-6"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-white">Trouver un membre</h2>
              <p className="text-xs text-zinc-400">
                Recherchez un pseudo Discord pour suspendre ou réactiver son accès
              </p>
            </div>

            <div className="inline-flex self-start rounded-full border border-white/[0.09] bg-[#0b0b10] p-1 text-xs">
              <button
                type="button"
                onClick={() => setOnlyBanned(false)}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  !onlyBanned ? "bg-white/[0.12] text-white" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Récents ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyBanned(true)}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  onlyBanned ? "bg-red-500/20 text-red-300" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Suspendus ({bannedCount})
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/[0.09] bg-[#0b0b10] px-4 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-zinc-500" />
            <input
              id="admin-simple-member-search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Tapez un pseudo Discord…"
              className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
            />
            {memberQuery ? (
              <button
                type="button"
                onClick={() => setMemberQuery("")}
                aria-label="Effacer la recherche"
                className="text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {filteredMembers.length > 0 ? (
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {filteredMembers.map((member) => {
                const moderatable = canModerateMember(member);
                return (
                  <li
                    key={member.discordId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/[0.07] text-sm font-semibold text-zinc-200">
                        {member.avatar ? (
                          <img
                            src={member.avatar}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          member.username.slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-white">
                            {member.username}
                          </p>
                          {member.role !== "user" ? (
                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              {roleLabel(member.role)}
                            </span>
                          ) : null}
                          {member.isBanned ? (
                            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                              Suspendu
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-zinc-500">
                          {member.isBanned && (member.banCleanReason || member.banReason)
                            ? `Motif : ${member.banCleanReason || member.banReason}`
                            : member.lastWatched?.title
                              ? `Dernier animé : ${member.lastWatched.title}`
                              : `Dernière visite : ${formatRelative(member.lastLoginAt)}`}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {member.isBanned ? (
                        <button
                          type="button"
                          disabled={!moderatable}
                          onClick={() => onUnbanUser(member.discordId)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-40"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>Réactiver</span>
                        </button>
                      ) : moderatable ? (
                        <button
                          type="button"
                          onClick={() => onRequestBanUser(member)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Suspendre</span>
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-500">Protégé</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-zinc-500">
              {onlyBanned
                ? "Aucun membre n'est suspendu actuellement."
                : "Aucun membre ne correspond à cette recherche."}
            </p>
          )}
        </section>

        {/* 5. Passerelle douce vers le Mode Ultra-Complet */}
        <section
          aria-label="Passer au mode Ultra-Complet"
          className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-white/[0.08] bg-[#0c0c12] px-6 py-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-zinc-200">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                Besoin des outils avancés et de la télémétrie complète ?
              </p>
              <p className="text-xs text-zinc-400">
                300 réglages, 7 bots, orchestrateur 22 agents IA, graphiques, bannissements IP et
                console temps réel.
              </p>
            </div>
          </div>

          <button
            id="admin-simple-go-expert-btn"
            type="button"
            onClick={() => onOpenExpertWorkspace("command")}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl bg-white px-4 text-xs font-semibold text-zinc-950 transition-opacity hover:opacity-90"
          >
            <span>Ouvrir le Mode Ultra-Complet</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      </main>
    </div>
  );
}
