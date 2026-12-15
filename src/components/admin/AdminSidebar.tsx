import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Command,
  FileClock,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Network,
  Shield,
  Sliders,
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
  const primaryNav: NavItem[] = [
    { id: "overview", label: "Vue d'ensemble", icon: LayoutDashboard },
    { id: "analytics", label: "Analytique", icon: BarChart3 },
    { id: "users", label: "Utilisateurs", icon: Users, meta: String(usersCount) },
    {
      id: "moderation",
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
      label: "Orchestrateur IA",
      icon: Network,
      meta: "22 agents",
    },
    { id: "health", label: "Santé API", icon: Activity, meta: onlineServicesLabel },
  ];

  const opsNav: NavItem[] = [
    { id: "site", label: "Site & Annonces", icon: Globe, meta: siteLocked ? "Fermé" : "Ouvert" },
    {
      id: "features",
      label: "Centre 300 Fonctions",
      icon: Sliders,
      meta:
        modifiedFeaturesCount > 0
          ? `${modifiedFeaturesCount}/${totalFeaturesCount}`
          : String(totalFeaturesCount),
    },
    { id: "audit", label: "Audit & Outils", icon: FileClock, meta: String(auditCount) },
  ];

  const renderNavGroup = (heading: string, items: NavItem[]) => (
    <div className="space-y-1">
      {!collapsed ? (
        <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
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
            title={collapsed ? item.label : undefined}
            className={
              active
                ? "flex w-full items-center justify-between gap-2.5 rounded-lg bg-white/[0.08] px-2.5 py-2 text-left text-[13px] font-semibold text-white transition-colors"
                : "flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-100"
            }
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon className={active ? "h-4 w-4 shrink-0 text-primary" : "h-4 w-4 shrink-0"} />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </span>
            {!collapsed && item.meta ? (
              <span
                className={
                  item.alertTone
                    ? "shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-red-400"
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
    <div className="flex h-full flex-col bg-[#0c0c11] text-zinc-100">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-primary/30 bg-primary/15 text-primary">
            <Shield className="h-3.5 w-3.5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold tracking-tight text-white">
                Nocturia Admin
              </p>
              <p className="truncate text-[11px] text-zinc-500">{roleLabel(currentUser.role)}</p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale"}
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200 lg:inline-flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.06] lg:hidden"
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
              ? "grid h-9 w-full place-items-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
              : "flex h-9 w-full items-center justify-between rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 text-xs text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200"
          }
        >
          <span className="flex items-center gap-2">
            <Command className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>Rechercher…</span> : null}
          </span>
          {!collapsed ? <kbd className="font-mono text-[10px] text-zinc-500">⌘K</kbd> : null}
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-1" aria-label="Navigation admin">
        {renderNavGroup("Pilotage", primaryNav)}
        {renderNavGroup("Contrôle", opsNav)}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/[0.08] p-3">
        {!collapsed ? (
          <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2 text-xs">
            <span className="flex items-center gap-2 text-zinc-400">
              {siteLocked ? (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Unlock className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>Statut public</span>
            </span>
            <span
              className={
                siteLocked
                  ? "font-mono text-[11px] font-semibold text-amber-300"
                  : "font-mono text-[11px] font-semibold text-emerald-400"
              }
            >
              {siteLocked ? "Verrouillé" : "Ouvert"}
            </span>
          </div>
        ) : null}

        <Link
          to="/"
          className={
            collapsed
              ? "grid h-9 w-full place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
              : "flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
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
          collapsed ? "w-[68px]" : "w-[256px]"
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
          <div className="relative z-10 h-full w-[264px] border-r border-white/[0.08]">
            {sidebarBody}
          </div>
        </div>
      ) : null}
    </>
  );
}
