import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Command,
  Compass,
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

  const pilotageNav: NavItem[] = [
    {
      id: "command",
      label: "Poste de pilotage",
      icon: Compass,
    },
    {
      id: "overview",
      label: "Vue d'ensemble",
      icon: LayoutDashboard,
    },
    {
      id: "analytics",
      label: "Analytique",
      icon: BarChart3,
    },
  ];

  const communityAndAiNav: NavItem[] = [
    {
      id: "users",
      label: "Utilisateurs",
      icon: Users,
      meta: String(usersCount),
    },
    {
      id: "moderation",
      label: "Centre Bots",
      icon: Bot,
      meta: combinedBotAlerts > 0 ? `${combinedBotAlerts}` : moderationEnabled ? "7" : "Pause",
      alertTone: combinedBotAlerts > 0,
    },
    {
      id: "agents",
      label: "Orchestrateur IA",
      icon: Network,
      meta: "22",
    },
    {
      id: "health",
      label: "Santé API",
      icon: Activity,
      meta: onlineServicesLabel,
    },
  ];

  const opsNav: NavItem[] = [
    {
      id: "site",
      label: "Site & Annonces",
      icon: Globe,
      meta: siteLocked ? "Fermé" : "Ouvert",
      alertTone: siteLocked,
    },
    {
      id: "features",
      label: "Centre 300 Fonctions",
      icon: Sliders,
      meta:
        modifiedFeaturesCount > 0
          ? `${modifiedFeaturesCount}/${totalFeaturesCount}`
          : String(totalFeaturesCount),
    },
    {
      id: "audit",
      label: "Audit & Outils",
      icon: FileClock,
      meta: String(auditCount),
    },
  ];

  const renderNavGroup = (heading: string, items: NavItem[]) => (
    <div className="space-y-1">
      {!collapsed ? (
        <p className="px-3 pb-1 text-[11px] font-medium text-zinc-500">{heading}</p>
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
            title={collapsed ? item.label : undefined}
            className={
              active
                ? "flex w-full items-center justify-between gap-2 rounded-xl bg-white/[0.09] px-3 py-2 text-left text-[13px] font-semibold text-white transition-colors"
                : "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-100"
            }
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={
                  active ? "h-4 w-4 shrink-0 text-primary" : "h-4 w-4 shrink-0 text-zinc-500"
                }
              />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </span>
            {!collapsed && item.meta ? (
              <span
                className={
                  item.alertTone
                    ? "shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-red-400"
                    : active
                      ? "shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums text-primary"
                      : "shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums text-zinc-500"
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
    <div className="flex h-full flex-col bg-[#090a10] text-zinc-100">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <Shield className="h-4 w-4" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-white">Nocturia</p>
              <p className="truncate text-[11px] text-zinc-400">
                Administration · {roleLabel(currentUser.role)}
              </p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale"}
          className="hidden h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200 lg:inline-flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            onCloseMobile();
          }}
          className={
            collapsed
              ? "grid h-9 w-full place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
              : "flex h-9 w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0e1018] px-3 text-xs text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200"
          }
        >
          <span className="flex items-center gap-2">
            <Command className="h-3.5 w-3.5 shrink-0 text-primary" />
            {!collapsed ? <span>Recherche rapide…</span> : null}
          </span>
          {!collapsed ? <kbd className="font-mono text-[10px] text-zinc-500">⌘K</kbd> : null}
        </button>
      </div>

      <nav
        className="nx-admin-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-1"
        aria-label="Navigation admin"
      >
        {renderNavGroup("Pilotage", pilotageNav)}
        {renderNavGroup("Communauté & IA", communityAndAiNav)}
        {renderNavGroup("Système & Réglages", opsNav)}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/[0.06] p-3">
        {!collapsed && onSwitchToSimpleMode ? (
          <button
            type="button"
            onClick={onSwitchToSimpleMode}
            className="flex h-9 w-full items-center justify-between rounded-xl border border-primary/25 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Vue Simplifiée</span>
            </span>
            <kbd className="font-mono text-[10px] opacity-75">Alt+M</kbd>
          </button>
        ) : null}

        {!collapsed ? (
          <div className="flex items-center justify-between rounded-xl bg-white/[0.025] px-3 py-2 text-xs">
            <span className="flex items-center gap-2 text-zinc-400">
              {siteLocked ? (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Unlock className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>Accès public</span>
            </span>
            <span
              className={
                siteLocked
                  ? "text-xs font-medium text-amber-300"
                  : "text-xs font-medium text-emerald-400"
              }
            >
              {siteLocked ? "Maintenance" : "Ouvert"}
            </span>
          </div>
        ) : null}

        <Link
          to="/"
          className={
            collapsed
              ? "grid h-9 w-full place-items-center rounded-xl text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
              : "flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
          }
          title={collapsed ? "Retour au site" : undefined}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          {!collapsed ? <span>Retour au site</span> : null}
        </Link>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.08] text-xs font-semibold text-zinc-200">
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
                <p className="truncate text-xs font-medium text-zinc-100">{currentUser.username}</p>
                <p className="truncate text-[11px] text-zinc-500">{roleLabel(currentUser.role)}</p>
              </div>
            ) : null}
          </div>
          {!collapsed ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Se déconnecter"
              aria-label="Se déconnecter"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-red-400"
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
        className={`hidden shrink-0 border-r border-white/[0.06] transition-[width] duration-200 lg:block ${
          collapsed ? "w-[68px]" : "w-[252px]"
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
          <div className="relative z-10 h-full w-[264px] border-r border-white/[0.06]">
            {sidebarBody}
          </div>
        </div>
      ) : null}
    </>
  );
}
