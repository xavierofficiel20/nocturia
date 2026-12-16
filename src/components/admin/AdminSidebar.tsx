import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Command,
  Cpu,
  FileClock,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Network,
  Shield,
  Sliders,
  Sparkles,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { roleLabel, type AdminWorkspaceId } from "./admin-types";
import type { AdminRole } from "@/lib/admin-features";

interface AdminSidebarProps {
  workspace: AdminWorkspaceId;
  onSelectWorkspace: (workspace: AdminWorkspaceId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenCommandPalette: () => void;
  onSwitchToSimpleMode?: () => void;
  siteLocked: boolean;
  usersCount: number;
  moderationUnreadCount: number;
  moderationEnabled: boolean;
  botsAlertCount?: number;
  modifiedFeaturesCount: number;
  totalFeaturesCount: number;
  auditCount: number;
  onlineServicesLabel: string;
  currentUser: {
    username: string;
    avatar: string | null;
    role: AdminRole;
  };
  onSignOut: () => void;
}

interface NavItem {
  id: AdminWorkspaceId;
  code: string;
  label: string;
  icon: typeof LayoutDashboard;
  meta?: string;
  alertTone?: boolean;
}

export function AdminSidebar({
  workspace,
  onSelectWorkspace,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenCommandPalette,
  onSwitchToSimpleMode,
  siteLocked,
  usersCount,
  moderationUnreadCount,
  moderationEnabled,
  botsAlertCount = 0,
  modifiedFeaturesCount,
  totalFeaturesCount,
  auditCount,
  onlineServicesLabel,
  currentUser,
  onSignOut,
}: AdminSidebarProps) {
  const combinedBotAlerts = moderationUnreadCount + botsAlertCount;

  const flightDeckNav: NavItem[] = [
    {
      id: "command",
      code: "01",
      label: "Poste NOC",
      icon: Cpu,
      meta: "LIVE",
    },
    {
      id: "overview",
      code: "02",
      label: "Vue d'ensemble",
      icon: LayoutDashboard,
    },
    {
      id: "analytics",
      code: "03",
      label: "Analytique",
      icon: BarChart3,
      meta: "360°",
    },
  ];

  const securityAndAiNav: NavItem[] = [
    {
      id: "users",
      code: "04",
      label: "Utilisateurs",
      icon: Users,
      meta: String(usersCount),
    },
    {
      id: "moderation",
      code: "05",
      label: "Centre Bots",
      icon: Bot,
      meta:
        combinedBotAlerts > 0
          ? `${combinedBotAlerts} alerte${combinedBotAlerts > 1 ? "s" : ""}`
          : moderationEnabled
            ? "7 bots"
            : "Pause",
      alertTone: combinedBotAlerts > 0,
    },
    {
      id: "agents",
      code: "06",
      label: "Orchestrateur IA",
      icon: Network,
      meta: "22 agents",
    },
    {
      id: "health",
      code: "07",
      label: "Santé API",
      icon: Activity,
      meta: onlineServicesLabel,
    },
  ];

  const opsNav: NavItem[] = [
    {
      id: "site",
      code: "08",
      label: "Site & Annonces",
      icon: Globe,
      meta: siteLocked ? "Fermé" : "Ouvert",
      alertTone: siteLocked,
    },
    {
      id: "features",
      code: "09",
      label: "Centre 300 Fonctions",
      icon: Sliders,
      meta:
        modifiedFeaturesCount > 0
          ? `${modifiedFeaturesCount}/${totalFeaturesCount}`
          : String(totalFeaturesCount),
    },
    {
      id: "audit",
      code: "10",
      label: "Audit & Outils",
      icon: FileClock,
      meta: String(auditCount),
    },
  ];

  const renderNavGroup = (heading: string, items: NavItem[]) => (
    <div className="space-y-0.5">
      {!collapsed ? (
        <p className="px-2.5 pb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
          {heading}
        </p>
      ) : null}
      {items.map((item) => {
        const Icon = item.icon;
        const active = workspace === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectWorkspace(item.id);
              onCloseMobile();
            }}
            title={collapsed ? `[${item.code}] ${item.label}` : undefined}
            className={
              active
                ? "flex w-full items-center justify-between gap-2 rounded-md border border-white/[0.1] bg-white/[0.08] px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-white transition-colors"
                : "flex w-full items-center justify-between gap-2 rounded-md border border-transparent px-2.5 py-1.5 text-left text-[12.5px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-100"
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              {!collapsed ? (
                <span className="w-4 shrink-0 font-mono text-[10px] text-zinc-600">
                  {item.code}
                </span>
              ) : null}
              <Icon
                className={active ? "h-3.5 w-3.5 shrink-0 text-primary" : "h-3.5 w-3.5 shrink-0"}
              />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </span>
            {!collapsed && item.meta ? (
              <span
                className={
                  item.alertTone
                    ? "shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold tabular-nums text-red-400"
                    : active
                      ? "shrink-0 whitespace-nowrap font-mono text-[10px] tabular-nums text-primary"
                      : "shrink-0 whitespace-nowrap font-mono text-[10px] tabular-nums text-zinc-500"
                }
              >
                {item.meta}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#08080c] text-zinc-100">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-primary/35 bg-primary/15 text-primary">
            <Shield className="h-3.5 w-3.5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-bold tracking-tight text-white">NOCTURIA NOC</p>
                <span className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[9px] font-semibold text-zinc-300">
                  EXPERT
                </span>
              </div>
              <p className="truncate font-mono text-[10px] text-zinc-500">
                {roleLabel(currentUser.role)} · 10 modules
              </p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale"}
          className="hidden h-6 w-6 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200 lg:inline-flex"
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-white/[0.06] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-2.5">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            onCloseMobile();
          }}
          className={
            collapsed
              ? "grid h-8 w-full place-items-center rounded-md border border-white/[0.1] bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
              : "flex h-8 w-full items-center justify-between rounded-md border border-white/[0.1] bg-[#0c0c12] px-2.5 text-xs text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200"
          }
        >
          <span className="flex items-center gap-2">
            <Command className="h-3.5 w-3.5 shrink-0 text-primary" />
            {!collapsed ? (
              <span className="font-mono text-[11px]">Palette &amp; 300 clés…</span>
            ) : null}
          </span>
          {!collapsed ? <kbd className="font-mono text-[10px] text-zinc-500">⌘K</kbd> : null}
        </button>
      </div>

      <nav
        className="nx-admin-scrollbar flex-1 space-y-4 overflow-y-auto px-2.5 py-1"
        aria-label="Navigation admin"
      >
        {renderNavGroup("Poste & Télémétrie", flightDeckNav)}
        {renderNavGroup("Sécurité, IA & Infra", securityAndAiNav)}
        {renderNavGroup("Gouvernance & Forensique", opsNav)}
      </nav>

      <div className="shrink-0 space-y-1.5 border-t border-white/[0.08] p-2.5">
        {!collapsed && onSwitchToSimpleMode ? (
          <button
            type="button"
            onClick={onSwitchToSimpleMode}
            className="flex h-8 w-full items-center justify-between rounded-md border border-primary/30 bg-primary/10 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Vue Ultra-Simplifiée</span>
            </span>
            <kbd className="font-mono text-[10px] opacity-75">Alt+M</kbd>
          </button>
        ) : null}

        {!collapsed ? (
          <div className="flex items-center justify-between rounded-md border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-zinc-400">
              {siteLocked ? (
                <Lock className="h-3 w-3 text-amber-400" />
              ) : (
                <Unlock className="h-3 w-3 text-emerald-400" />
              )}
              <span>Accès public</span>
            </span>
            <span
              className={
                siteLocked
                  ? "font-mono text-[10px] font-semibold text-amber-300"
                  : "font-mono text-[10px] font-semibold text-emerald-400"
              }
            >
              {siteLocked ? "LOCKED" : "OPEN"}
            </span>
          </div>
        ) : null}

        <Link
          to="/"
          className={
            collapsed
              ? "grid h-8 w-full place-items-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
              : "flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
          }
          title={collapsed ? "Retour au site" : undefined}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          {!collapsed ? <span>Retour au site</span> : null}
        </Link>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md bg-white/[0.08] text-xs font-semibold text-zinc-300">
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                currentUser.username.slice(0, 1).toUpperCase()
              )}
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-zinc-200">{currentUser.username}</p>
                <p className="truncate font-mono text-[10px] text-zinc-500">
                  {roleLabel(currentUser.role)}
                </p>
              </div>
            ) : null}
          </div>
          {!collapsed ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Se déconnecter"
              aria-label="Se déconnecter"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 border-r border-white/[0.08] transition-[width] duration-200 lg:block ${
          collapsed ? "w-[60px]" : "w-[244px]"
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarBody}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Fermer la navigation"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full w-[256px] border-r border-white/[0.08]">
            {sidebarBody}
          </div>
        </div>
      ) : null}
    </>
  );
}
