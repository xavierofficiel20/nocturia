import { useMemo, useState } from "react";
import {
  Check,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import {
  BAN_DURATION_PRESETS,
  filterAdminMembers,
  summarizeAdminHealth,
  type SimpleMemberFilter,
} from "@/lib/admin-simple";
import {
  formatNum,
  formatRelative,
  REASON_LABELS,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminRole,
  type AdminUserRow,
  type AnalyticsPayload,
  type HealthPayload,
  type ModerationBotStatePayload,
  type ReasonType,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "@/components/admin/admin-types";
import { cn } from "@/lib/utils";

type AdminTab = "overview" | "members" | "security" | "logs";

export interface AdminSimpleInterfaceProps {
  currentUserRole: AdminRole;
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  users: AdminUserRow[];
  health: HealthPayload | null;
  siteStatus: SiteStatusState;
  moderation: ModerationBotStatePayload | null;
  bots: AdminBotsStatePayload | null;
  siteLogs: SiteActivityLogEntry[];
  refreshing: boolean;
  savingSite: boolean;
  checkingHealth: boolean;
  scanningModeration: boolean;
  runningBots: boolean;
  busyAlertId: string | null;
  onRefreshAll: () => void;
  onTestHealth: () => void;
  onSaveSiteStatus: (next: Partial<SiteStatusState>) => Promise<void>;
  onChangeRole: (target: AdminUserRow, role: AdminRole) => Promise<void>;
  onModerateUser: (
    discordId: string,
    action: "ban" | "unban" | "kick",
    reason?: string,
    durationMs?: number,
  ) => Promise<void>;
  onScanModeration: () => Promise<void>;
  onToggleModerationEnabled: (enabled: boolean) => Promise<void>;
  onModerationAlertAction: (alertId: string, action: "resolve" | "false_positive") => Promise<void>;
  onUnsuspendModeration: (discordId: string) => Promise<void>;
  onRunBots: () => Promise<void>;
  onRefreshLogs: () => void;
}

export function AdminSimpleInterface({
  currentUserRole,
  stats,
  analytics,
  users,
  health,
  siteStatus,
  moderation,
  bots,
  siteLogs,
  refreshing,
  savingSite,
  checkingHealth,
  scanningModeration,
  runningBots,
  busyAlertId,
  onRefreshAll,
  onTestHealth,
  onSaveSiteStatus,
  onChangeRole,
  onModerateUser,
  onScanModeration,
  onToggleModerationEnabled,
  onModerationAlertAction,
  onUnsuspendModeration,
  onRunBots,
  onRefreshLogs,
}: AdminSimpleInterfaceProps) {
  const { preferences } = useThemePreferences();
  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  const [tab, setTab] = useState<AdminTab>("overview");
  const [memberQuery, setMemberQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState<SimpleMemberFilter>("all");

  const [reasonType, setReasonType] = useState<ReasonType>(siteStatus.reasonType);
  const [reasonMessage, setReasonMessage] = useState(siteStatus.reasonMessage);
  const [siteDraftDirty, setSiteDraftDirty] = useState(false);

  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDurationIndex, setBanDurationIndex] = useState(0);
  const [submittingBan, setSubmittingBan] = useState(false);

  const effectiveReasonType = siteDraftDirty ? reasonType : siteStatus.reasonType;
  const effectiveReasonMessage = siteDraftDirty ? reasonMessage : siteStatus.reasonMessage;

  const healthSummary = useMemo(
    () => summarizeAdminHealth(health, siteStatus),
    [health, siteStatus],
  );

  const filteredMembers = useMemo(
    () => filterAdminMembers(users, memberQuery, memberFilter),
    [memberFilter, memberQuery, users],
  );

  const servicesList = useMemo(
    () => (health ? [health.database, ...health.services] : []),
    [health],
  );

  const activeAlerts = useMemo(
    () =>
      (moderation?.alerts ?? []).filter(
        (a) => a.status !== "resolved" && a.status !== "false_positive",
      ),
    [moderation?.alerts],
  );

  const activeSuspensions = moderation?.activeSuspensions ?? [];

  const handleToggleSiteLock = async () => {
    await onSaveSiteStatus({
      isLocked: !siteStatus.isLocked,
      reasonType: effectiveReasonType,
      reasonTitle: REASON_LABELS[effectiveReasonType],
      reasonMessage: effectiveReasonMessage,
    });
    setSiteDraftDirty(false);
  };

  const handleSaveSiteDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSiteStatus({
      reasonType: effectiveReasonType,
      reasonTitle: REASON_LABELS[effectiveReasonType],
      reasonMessage: effectiveReasonMessage,
    });
    setSiteDraftDirty(false);
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    setSubmittingBan(true);
    try {
      const preset = BAN_DURATION_PRESETS[banDurationIndex];
      await onModerateUser(
        banTarget.discordId,
        "ban",
        banReason.trim() || "Non-respect des règles",
        preset?.durationMs,
      );
      setBanTarget(null);
      setBanReason("");
      setBanDurationIndex(0);
    } finally {
      setSubmittingBan(false);
    }
  };

  const panelClass = cn(
    "overflow-hidden rounded-[26px] border backdrop-blur-xl",
    isLightTheme
      ? "border-black/10 bg-white/78"
      : "border-white/11 bg-white/[0.045] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
  );

  const subtleDivider = isLightTheme ? "divide-black/[0.07]" : "divide-white/[0.08]";

  return (
    <div
      data-testid="admin-simple-view"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {/* Atmosphère cinéma Nocturia */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-32 left-[-8%] h-[600px] w-[760px] rounded-full blur-[140px]"
            style={{ background: atmospheric.topGlowRgba }}
          />
          <div
            className="absolute top-[20%] right-[-8%] h-[540px] w-[620px] rounded-full blur-[150px]"
            style={{ background: atmospheric.midGlowRgba }}
          />
          <div
            className="absolute bottom-[-8%] left-[22%] h-[500px] w-[720px] rounded-full blur-[160px]"
            style={{ background: atmospheric.bottomGlowRgba }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="mx-auto w-full max-w-[1440px] px-4 pt-28 sm:px-8 sm:pt-32 lg:px-10">
        {/* En-tête épuré */}
        <header className="flex flex-col gap-5 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1
              className={cn(
                "font-display text-4xl font-bold leading-[1.03] tracking-[-0.03em] sm:text-5xl lg:text-[54px]",
                isLightTheme ? "text-foreground" : "text-white",
              )}
            >
              Administration
            </h1>
            <p
              className={cn(
                "mt-3 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums",
                isLightTheme ? "text-muted-foreground" : "text-white/62",
              )}
            >
              <span
                className={cn(
                  "inline-block h-2 w-2 rounded-full",
                  healthSummary.tone === "ok"
                    ? "bg-emerald-400"
                    : healthSummary.tone === "locked"
                      ? "bg-rose-400"
                      : "bg-amber-400",
                )}
              />
              <span>{healthSummary.label}</span>
              <span aria-hidden="true">·</span>
              <span>{formatNum(stats?.counts.users)} membres</span>
              <span aria-hidden="true">·</span>
              <span>{formatNum(stats?.counts.active24h)} actifs (24h)</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRefreshAll}
              disabled={refreshing}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full border px-5 text-xs font-medium backdrop-blur-md transition-all active:scale-[0.97] disabled:opacity-50",
                isLightTheme
                  ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                  : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
              )}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              <span>Actualiser</span>
            </button>

            <button
              type="button"
              data-testid="admin-site-lock-btn"
              onClick={() => void handleToggleSiteLock()}
              disabled={savingSite}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full px-5 text-xs font-semibold transition-all active:scale-[0.97] disabled:opacity-50",
                siteStatus.isLocked
                  ? "bg-emerald-400 text-[#0c1310] hover:bg-emerald-300"
                  : isLightTheme
                    ? "bg-foreground text-background hover:bg-foreground/90"
                    : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] hover:bg-white",
              )}
            >
              {siteStatus.isLocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Rouvrir le site</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Verrouiller le site</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* 4 onglets horizontaux épurés */}
        <nav
          role="tablist"
          aria-label="Sections d'administration"
          className="no-scrollbar mb-8 flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              ["overview", "Aperçu", null],
              ["members", "Membres", users.length || null],
              ["security", "Sécurité", activeAlerts.length || null],
              ["logs", "Journal", null],
            ] as const
          ).map(([id, label, count]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-testid={`admin-tab-${id}`}
                aria-selected={active}
                onClick={() => setTab(id)}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-xs transition-all active:scale-[0.97]",
                  active
                    ? isLightTheme
                      ? "bg-foreground font-semibold text-background"
                      : "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]"
                    : isLightTheme
                      ? "border border-black/10 bg-black/[0.04] font-medium text-foreground/80 hover:bg-black/[0.08]"
                      : "border border-white/14 bg-white/[0.06] font-medium text-white/80 backdrop-blur-md hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                )}
              >
                <span>{label}</span>
                {count ? (
                  <span className="font-mono text-[11px] opacity-70 tabular-nums">{count}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Onglet 1 : Aperçu */}
        {tab === "overview" ? (
          <div className="space-y-6">
            {/* Barre KPI unifiée (1 seul panneau en verre, pas de cartes imbriquées) */}
            <section
              className={cn(
                panelClass,
                "grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0",
                subtleDivider,
              )}
            >
              {[
                { label: "Membres", value: formatNum(stats?.counts.users) },
                { label: "Actifs 24h", value: formatNum(stats?.counts.active24h) },
                { label: "Profils", value: formatNum(stats?.counts.profiles) },
                { label: "Épisodes vus", value: formatNum(stats?.counts.history, true) },
              ].map((kpi) => (
                <div key={kpi.label} className="p-6 sm:p-7">
                  <p
                    className={cn(
                      "text-xs font-medium",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  >
                    {kpi.label}
                  </p>
                  <p
                    className={cn(
                      "mt-2 font-display text-3xl font-bold tracking-[-0.03em] tabular-nums sm:text-4xl",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    {kpi.value}
                  </p>
                </div>
              ))}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Contrôle d'accès au site */}
              <section className={cn(panelClass, "p-6 sm:p-8")}>
                <div className="flex items-center justify-between gap-4">
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Accès au site
                  </h2>
                  <span
                    className={cn(
                      "font-mono text-xs",
                      siteStatus.isLocked ? "text-rose-300" : "text-emerald-300",
                    )}
                  >
                    {siteStatus.isLocked ? "Verrouillé" : "Ouvert"}
                  </span>
                </div>

                <form onSubmit={(e) => void handleSaveSiteDraft(e)} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="site-reason-type"
                      className={cn(
                        "block text-xs font-medium",
                        isLightTheme ? "text-foreground/75" : "text-white/70",
                      )}
                    >
                      Motif affiché en cas de fermeture
                    </label>
                    <select
                      id="site-reason-type"
                      value={effectiveReasonType}
                      onChange={(e) => {
                        setReasonType(e.target.value as ReasonType);
                        setSiteDraftDirty(true);
                      }}
                      className={cn(
                        "mt-2 h-11 w-full rounded-2xl border pl-4 pr-10 text-sm outline-hidden",
                        isLightTheme
                          ? "border-black/12 bg-white text-foreground"
                          : "border-white/14 bg-[#0c0f18]/75 text-white",
                      )}
                    >
                      {(Object.keys(REASON_LABELS) as ReasonType[]).map((key) => (
                        <option key={key} value={key}>
                          {REASON_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="site-reason-message"
                      className={cn(
                        "block text-xs font-medium",
                        isLightTheme ? "text-foreground/75" : "text-white/70",
                      )}
                    >
                      Message
                    </label>
                    <input
                      id="site-reason-message"
                      value={effectiveReasonMessage}
                      onChange={(e) => {
                        setReasonMessage(e.target.value);
                        setSiteDraftDirty(true);
                      }}
                      placeholder="Maintenance rapide en cours…"
                      className={cn(
                        "mt-2 h-11 w-full rounded-2xl border px-4 text-sm outline-hidden",
                        isLightTheme
                          ? "border-black/12 bg-white text-foreground placeholder:text-muted-foreground"
                          : "border-white/14 bg-[#0c0f18]/65 text-white placeholder:text-white/40",
                      )}
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={savingSite || !siteDraftDirty}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full border px-5 text-xs font-semibold transition-all disabled:opacity-40",
                        isLightTheme
                          ? "border-black/12 bg-black/[0.05] text-foreground hover:bg-black/[0.1]"
                          : "border-white/16 bg-white/[0.08] text-white hover:border-white/32 hover:bg-white/[0.14]",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Enregistrer le message</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* État des services */}
              <section className={cn(panelClass, "flex flex-col")}>
                <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-6 sm:px-8 sm:pt-8">
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Services
                  </h2>
                  <button
                    type="button"
                    onClick={onTestHealth}
                    disabled={checkingHealth}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors disabled:opacity-50",
                      isLightTheme
                        ? "border-black/12 bg-black/[0.04] text-foreground"
                        : "border-white/14 bg-white/[0.06] text-white/85 hover:bg-white/[0.12]",
                    )}
                  >
                    {checkingHealth ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>Tester</span>
                  </button>
                </div>

                <div className={cn("divide-y px-6 pb-4 sm:px-8", subtleDivider)}>
                  {servicesList.length === 0 ? (
                    <p
                      className={cn(
                        "py-6 text-xs",
                        isLightTheme ? "text-muted-foreground" : "text-white/55",
                      )}
                    >
                      Vérification en cours…
                    </p>
                  ) : (
                    servicesList.map((service) => (
                      <div
                        key={service.key}
                        className="flex items-center justify-between gap-3 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              service.ok ? "bg-emerald-400" : "bg-rose-400",
                            )}
                          />
                          <span
                            className={cn(
                              "truncate text-sm font-medium",
                              isLightTheme ? "text-foreground" : "text-white/90",
                            )}
                          >
                            {service.name}
                          </span>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 font-mono text-xs tabular-nums",
                            isLightTheme ? "text-muted-foreground" : "text-white/55",
                          )}
                        >
                          {service.ok ? `${service.latency} ms` : "Hors ligne"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Top animés vus (uniquement si données présentes) */}
            {analytics && analytics.topWatchedAnime.length > 0 ? (
              <section className={cn(panelClass, "p-6 sm:p-8")}>
                <h2
                  className={cn(
                    "mb-4 font-display text-xl font-bold tracking-[-0.02em]",
                    isLightTheme ? "text-foreground" : "text-white",
                  )}
                >
                  Animés les plus vus
                </h2>
                <div className={cn("divide-y", subtleDivider)}>
                  {analytics.topWatchedAnime.slice(0, 5).map((item, idx) => (
                    <div
                      key={item.animeId}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className={cn(
                            "w-5 shrink-0 font-mono text-xs tabular-nums",
                            isLightTheme ? "text-muted-foreground" : "text-white/45",
                          )}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className={cn(
                            "truncate text-sm font-medium",
                            isLightTheme ? "text-foreground" : "text-white/90",
                          )}
                        >
                          {item.title}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 font-mono text-xs tabular-nums",
                          isLightTheme ? "text-muted-foreground" : "text-white/55",
                        )}
                      >
                        {formatNum(item.views)} vues
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}

        {/* Onglet 2 : Membres */}
        {tab === "members" ? (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-sm flex-1">
                <Search
                  className={cn(
                    "pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2",
                    isLightTheme ? "text-muted-foreground" : "text-white/55",
                  )}
                />
                <input
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Rechercher un membre…"
                  aria-label="Rechercher un membre"
                  className={cn(
                    "h-11 w-full rounded-full border pl-11 pr-9 text-xs outline-hidden backdrop-blur-xl",
                    isLightTheme
                      ? "border-black/12 bg-white/80 text-foreground placeholder:text-muted-foreground"
                      : "border-white/16 bg-[#0c0f18]/65 text-white placeholder:text-white/48 focus:border-white/38",
                  )}
                />
                {memberQuery ? (
                  <button
                    type="button"
                    onClick={() => setMemberQuery("")}
                    aria-label="Effacer"
                    className="absolute right-3 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center text-white/60 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {(
                  [
                    ["all", "Tous"],
                    ["staff", "Staff"],
                    ["banned", "Suspendus"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMemberFilter(key)}
                    className={cn(
                      "h-10 rounded-full px-4 text-xs transition-colors",
                      memberFilter === key
                        ? isLightTheme
                          ? "bg-foreground font-semibold text-background"
                          : "bg-white/[0.16] font-semibold text-white"
                        : isLightTheme
                          ? "border border-black/10 bg-black/[0.04] font-medium text-muted-foreground hover:text-foreground"
                          : "border border-white/14 bg-white/[0.05] font-medium text-white/65 hover:text-white",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <section className={cn(panelClass, "divide-y", subtleDivider)}>
              {filteredMembers.length === 0 ? (
                <p
                  className={cn(
                    "p-10 text-center text-sm",
                    isLightTheme ? "text-muted-foreground" : "text-white/60",
                  )}
                >
                  Aucun membre trouvé.
                </p>
              ) : (
                filteredMembers.map((member) => (
                  <div
                    key={member.discordId}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={cn(
                            "truncate text-sm font-semibold",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          {member.username}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-[11px]",
                            member.isBanned
                              ? "text-rose-300"
                              : isLightTheme
                                ? "text-muted-foreground"
                                : "text-white/55",
                          )}
                        >
                          {member.isBanned ? "Suspendu" : roleLabel(member.role)}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "mt-1 font-mono text-xs tabular-nums",
                          isLightTheme ? "text-muted-foreground" : "text-white/50",
                        )}
                      >
                        {member.profilesCount} profil{member.profilesCount > 1 ? "s" : ""} ·{" "}
                        {member.historyCount} ép. · {formatRelative(member.lastLoginAt)}
                      </p>
                    </div>

                    {!member.isOwner ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {currentUserRole === "founder" ? (
                          <select
                            aria-label={`Rôle de ${member.username}`}
                            value={member.role}
                            onChange={(e) => void onChangeRole(member, e.target.value as AdminRole)}
                            className={cn(
                              "h-9 rounded-full border px-3 text-xs font-medium outline-hidden",
                              isLightTheme
                                ? "border-black/12 bg-white text-foreground"
                                : "border-white/14 bg-[#0d1018]/90 text-white/88",
                            )}
                          >
                            <option value="user">Membre</option>
                            <option value="staff">Staff</option>
                            <option value="founder">Fondateur</option>
                          </select>
                        ) : null}

                        {member.isBanned ? (
                          <button
                            type="button"
                            onClick={() => void onModerateUser(member.discordId, "unban")}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Réactiver</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBanTarget(member)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/12 px-3.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/22"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Suspendre</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void onModerateUser(member.discordId, "kick")}
                          title="Fermer les sessions actives"
                          className={cn(
                            "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors",
                            isLightTheme
                              ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                              : "border-white/14 bg-white/[0.06] text-white/80 hover:bg-white/[0.12] hover:text-white",
                          )}
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Déconnecter</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>
          </div>
        ) : null}

        {/* Onglet 3 : Sécurité */}
        {tab === "security" ? (
          <div className="space-y-6">
            <section className={cn(panelClass, "divide-y", subtleDivider)}>
              <div className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-8">
                <div className="flex items-center gap-3.5">
                  <Shield className="h-5 w-5 text-primary" />
                  <div>
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      Modération automatique
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 text-xs",
                        isLightTheme ? "text-muted-foreground" : "text-white/55",
                      )}
                    >
                      {activeAlerts.length} alerte{activeAlerts.length > 1 ? "s" : ""} ·{" "}
                      {activeSuspensions.length} suspension{activeSuspensions.length > 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={Boolean(moderation?.config.enabled)}
                    onCheckedChange={(checked) => void onToggleModerationEnabled(checked)}
                    aria-label="Activer la modération automatique"
                  />
                  <button
                    type="button"
                    onClick={() => void onScanModeration()}
                    disabled={scanningModeration}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors disabled:opacity-50",
                      isLightTheme
                        ? "border-black/12 bg-black/[0.04] text-foreground"
                        : "border-white/16 bg-white/[0.06] text-white/88 hover:bg-white/[0.12]",
                    )}
                  >
                    {scanningModeration ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    <span>Analyser</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-8">
                <div className="flex items-center gap-3.5">
                  <ShieldAlert className="h-5 w-5 text-primary" />
                  <div>
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      Vérifications automatiques
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 font-mono text-xs tabular-nums",
                        isLightTheme ? "text-muted-foreground" : "text-white/55",
                      )}
                    >
                      {bots
                        ? `${bots.totals.okCount} OK · ${bots.totals.warningCount} avertissement${bots.totals.warningCount > 1 ? "s" : ""} · ${bots.totals.criticalCount} critique${bots.totals.criticalCount > 1 ? "s" : ""}`
                        : "Prêt"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onRunBots()}
                  disabled={runningBots}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors disabled:opacity-50",
                    isLightTheme
                      ? "border-black/12 bg-black/[0.04] text-foreground"
                      : "border-white/16 bg-white/[0.06] text-white/88 hover:bg-white/[0.12]",
                  )}
                >
                  {runningBots ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Lancer</span>
                </button>
              </div>
            </section>

            {activeAlerts.length > 0 ? (
              <section className={cn(panelClass, "divide-y", subtleDivider)}>
                {activeAlerts.map((alert) => {
                  const busy = busyAlertId === alert.id;
                  return (
                    <div
                      key={alert.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          {alert.username}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 text-xs",
                            isLightTheme ? "text-muted-foreground" : "text-white/58",
                          )}
                        >
                          {alert.summary}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onModerationAlertAction(alert.id, "resolve")}
                          className="h-9 rounded-full bg-[#f5f0e6] px-4 text-xs font-semibold text-[#111318] transition-colors hover:bg-white disabled:opacity-50"
                        >
                          Résoudre
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onModerationAlertAction(alert.id, "false_positive")}
                          className="h-9 rounded-full border border-white/14 bg-white/[0.06] px-4 text-xs font-medium text-white/80 hover:bg-white/[0.12] disabled:opacity-50"
                        >
                          Ignorer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            ) : null}

            {activeSuspensions.length > 0 ? (
              <section className={cn(panelClass, "divide-y", subtleDivider)}>
                {activeSuspensions.map((s) => (
                  <div
                    key={s.discordId}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                  >
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          isLightTheme ? "text-foreground" : "text-white",
                        )}
                      >
                        {s.username}
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 text-xs",
                          isLightTheme ? "text-muted-foreground" : "text-white/55",
                        )}
                      >
                        {s.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onUnsuspendModeration(s.discordId)}
                      className="h-9 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-4 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Lever
                    </button>
                  </div>
                ))}
              </section>
            ) : null}
          </div>
        ) : null}

        {/* Onglet 4 : Journal */}
        {tab === "logs" ? (
          <section className={panelClass}>
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-5 sm:px-8">
              <h2
                className={cn(
                  "font-display text-xl font-bold tracking-[-0.02em]",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                Activité récente
              </h2>
              <button
                type="button"
                onClick={onRefreshLogs}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors",
                  isLightTheme
                    ? "border-black/12 bg-black/[0.04] text-foreground"
                    : "border-white/14 bg-white/[0.06] text-white/85 hover:bg-white/[0.12]",
                )}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Actualiser</span>
              </button>
            </div>

            <div className={cn("divide-y", subtleDivider)}>
              {siteLogs.length === 0 ? (
                <p
                  className={cn(
                    "p-10 text-center text-sm",
                    isLightTheme ? "text-muted-foreground" : "text-white/58",
                  )}
                >
                  Aucun événement récent.
                </p>
              ) : (
                siteLogs.slice(0, 60).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-1 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-8"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          entry.level === "error"
                            ? "bg-rose-400"
                            : entry.level === "warning"
                              ? "bg-amber-400"
                              : "bg-emerald-400",
                        )}
                      />
                      <p
                        className={cn(
                          "truncate text-sm",
                          isLightTheme ? "text-foreground" : "text-white/88",
                        )}
                      >
                        {entry.details || entry.eventType}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 font-mono text-xs tabular-nums",
                        isLightTheme ? "text-muted-foreground" : "text-white/50",
                      )}
                    >
                      {entry.username ? `${entry.username} · ` : ""}
                      {formatRelative(entry.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        ) : null}
      </div>

      {/* Modale de suspension de compte */}
      {banTarget ? (
        <Dialog open onOpenChange={() => setBanTarget(null)}>
          <DialogContent className="rounded-[26px] border border-white/16 bg-[#111524]/95 p-6 backdrop-blur-2xl sm:max-w-md">
            <DialogTitle className="font-display text-2xl font-bold text-white">
              Suspendre {banTarget.username}
            </DialogTitle>
            <DialogDescription className="text-xs text-white/65">
              Choisis une durée et un motif.
            </DialogDescription>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                {BAN_DURATION_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setBanDurationIndex(idx)}
                    className={cn(
                      "h-9 rounded-full px-4 text-xs transition-colors",
                      banDurationIndex === idx
                        ? "bg-[#f5f0e6] font-semibold text-[#111318]"
                        : "border border-white/14 bg-white/[0.06] font-medium text-white/80 hover:bg-white/[0.12]",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <input
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Motif de la suspension…"
                className="h-11 w-full rounded-2xl border border-white/14 bg-[#0c0f18]/75 px-4 text-sm text-white outline-hidden placeholder:text-white/40 focus:border-white/38"
              />
            </div>

            <DialogFooter className="mt-5 flex-row gap-2.5">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="h-11 flex-1 rounded-full border border-white/16 bg-white/[0.06] px-5 text-xs font-medium text-white/90 hover:bg-white/[0.12]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={submittingBan}
                onClick={() => void handleConfirmBan()}
                className="h-11 flex-1 rounded-full bg-rose-500 px-5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                Confirmer
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
