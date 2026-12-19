import type { AdminUserRow, HealthPayload, SiteStatusState } from "@/components/admin/admin-types";

export type SimpleMemberFilter = "all" | "banned" | "staff";

export interface AdminHealthSummary {
  tone: "ok" | "warn" | "locked";
  label: string;
  healthyServices: number;
  totalServices: number;
  avgLatencyMs: number;
}

export const BAN_DURATION_PRESETS: Array<{ label: string; durationMs?: number }> = [
  { label: "24 heures", durationMs: 24 * 60 * 60 * 1000 },
  { label: "7 jours", durationMs: 7 * 24 * 60 * 60 * 1000 },
  { label: "30 jours", durationMs: 30 * 24 * 60 * 60 * 1000 },
  { label: "Définitif" },
];

export function filterAdminMembers(
  users: AdminUserRow[],
  query: string,
  filter: SimpleMemberFilter,
): AdminUserRow[] {
  const q = query.trim().toLowerCase();
  return users.filter((u) => {
    if (filter === "banned" && !u.isBanned) return false;
    if (filter === "staff" && u.role !== "staff" && u.role !== "founder") return false;
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.discordId.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });
}

export function summarizeAdminHealth(
  health: HealthPayload | null,
  siteStatus: SiteStatusState,
): AdminHealthSummary {
  const list = health ? [health.database, ...health.services] : [];
  const totalServices = list.length;
  const healthyServices = list.filter((s) => s.ok).length;
  const avgLatencyMs =
    totalServices > 0
      ? Math.round(
          list.reduce((sum, s) => sum + (Number.isFinite(s.latency) ? s.latency : 0), 0) /
            totalServices,
        )
      : 0;

  if (siteStatus.isLocked) {
    return {
      tone: "locked",
      label: "Site verrouillé",
      healthyServices,
      totalServices,
      avgLatencyMs,
    };
  }

  if (totalServices > 0 && healthyServices < totalServices) {
    return {
      tone: "warn",
      label: `${totalServices - healthyServices} service${totalServices - healthyServices > 1 ? "s" : ""} dégradé${totalServices - healthyServices > 1 ? "s" : ""}`,
      healthyServices,
      totalServices,
      avgLatencyMs,
    };
  }

  return {
    tone: "ok",
    label: "Tout fonctionne",
    healthyServices,
    totalServices,
    avgLatencyMs,
  };
}
