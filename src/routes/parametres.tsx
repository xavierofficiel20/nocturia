import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DesktopSettings } from "@/components/nocturia/DesktopSettings";
import { useTV } from "@/lib/tv-context";
import { buildNoIndexHead } from "@/lib/seo";

const TVSettingsView = lazy(() =>
  import("@/components/tv/views/TVSettingsView").then((m) => ({ default: m.TVSettingsView })),
);

export const Route = createFileRoute("/parametres")({
  head: () =>
    buildNoIndexHead({
      title: "Paramètres — Nocturia",
      description:
        "Personnalise l'apparence, le lecteur vidéo et ton confort de visionnage sur Nocturia.",
    }),
  component: Parametres,
});

function Parametres() {
  const { isTVMode } = useTV();
  if (isTVMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <TVSettingsView />
      </Suspense>
    );
  }
  return <DesktopSettings />;
}
