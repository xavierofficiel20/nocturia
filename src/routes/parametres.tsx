import { createFileRoute } from "@tanstack/react-router";
import { DesktopSettings } from "@/components/nocturia/DesktopSettings";
import { MobileSettings } from "@/components/nocturia/MobileSettings";

export const Route = createFileRoute("/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres — Nocturia" },
      {
        name: "description",
        content:
          "Personnalise tout Nocturia : couleurs, fond, écriture, page d'accueil, lecture et outils pratiques.",
      },
      { property: "og:title", content: "Paramètres — Nocturia" },
      {
        property: "og:description",
        content: "Personnalisation complète de Nocturia sur ordinateur et mobile.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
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
