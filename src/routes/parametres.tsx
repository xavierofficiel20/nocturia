import { createFileRoute } from "@tanstack/react-router";
import { DesktopSettings } from "@/components/nocturia/DesktopSettings";
import { MobileSettings } from "@/components/nocturia/MobileSettings";
import { buildNoIndexHead } from "@/lib/seo";

export const Route = createFileRoute("/parametres")({
  head: () =>
    buildNoIndexHead({
      title: "Paramètres — Nocturia",
      description:
        "Personnalise tout Nocturia : couleurs, fond, écriture, page d'accueil, lecture et outils pratiques.",
    }),
  component: Parametres,
});

function Parametres() {
  return (
    <>
      <MobileSettings />
      <DesktopSettings />
    </>
  );
}
