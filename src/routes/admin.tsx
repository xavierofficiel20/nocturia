import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Administration — Nocturia" },
      {
        name: "description",
        content: "Console d'administration, analytique et contrôle Nocturia.",
      },
    ],
  }),
  component: AdminDashboardShell,
});
