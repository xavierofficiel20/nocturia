import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";
import { buildNoIndexHead } from "@/lib/seo";

export const Route = createFileRoute("/admin")({
  head: () =>
    buildNoIndexHead({
      title: "Administration — Nocturia",
      description: "Console d'administration, analytique et contrôle Nocturia.",
    }),
  component: AdminDashboardShell,
});
