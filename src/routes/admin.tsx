import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { buildNoIndexHead } from "@/lib/seo";

const AdminDashboardShell = lazy(() =>
  import("@/components/admin/AdminDashboardShell").then((mod) => ({
    default: mod.AdminDashboardShell,
  })),
);

function AdminRouteComponent() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#09090d] text-zinc-400">
          <div className="flex items-center gap-2.5 text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Chargement de la console d&apos;administration…</span>
          </div>
        </div>
      }
    >
      <AdminDashboardShell />
    </Suspense>
  );
}

export const Route = createFileRoute("/admin")({
  head: () =>
    buildNoIndexHead({
      title: "Administration — Nocturia",
      description: "Console d'administration, analytique et contrôle Nocturia.",
    }),
  component: AdminRouteComponent,
});
