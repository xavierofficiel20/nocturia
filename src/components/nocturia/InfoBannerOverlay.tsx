import { useEffect, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, X } from "lucide-react";
import { useThemePreferences } from "@/lib/theme";

const DISMISSED_KEY = "nocturia_info_banner_dismissed";

export function InfoBannerOverlay() {
  const { preferences } = useThemePreferences();
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISSED_KEY) === "1");
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  };

  if (dismissed || !preferences.showInfoBanner) return null;

  return (
    <div className="fixed bottom-[76px] left-4 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-auto lg:bottom-5 lg:left-5">
      <div className="relative rounded-2xl border border-white/[0.12] bg-[#111118]/96 p-4 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.85)] backdrop-blur-md">
        <button
          onClick={handleDismiss}
          aria-label="Fermer le bandeau d'information"
          className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <div className="flex items-start gap-3 pr-6">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-foreground">
              Information importante — Nocturia
            </h3>
            <div className="text-xs leading-relaxed text-muted-foreground">
              {!expanded ? (
                <>
                  <p className="mb-2 line-clamp-2">
                    <strong className="text-foreground/90">
                      Un projet indépendant et 100 % gratuit.
                    </strong>{" "}
                    Nocturia est mené par une seule personne : un lecteur d&apos;animés clair,
                    gratuit, sans abonnement ni frais cachés.
                  </p>
                  <button
                    onClick={() => setExpanded(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Voir plus <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <div className="max-h-[70vh] overflow-y-auto pr-2">
                    <p className="mb-3">
                      <strong>Un projet indépendant et 100 % gratuit</strong> Nocturia est mené par
                      une seule personne : un lecteur d'animés clair, gratuit, sans abonnement ni
                      frais cachés. Tout repose sur des services et hébergements gratuits, ce qui
                      permet de garder l'accès libre.
                    </p>
                    <p className="mb-3">
                      <strong>Ce que cela implique au quotidien</strong> Les services gratuits ont
                      leurs limites : chargements parfois plus longs, quotas temporaires ou coupures
                      aux heures de pointe. Les bugs sont corrigés au fil des signalements et le
                      lecteur est ajusté régulièrement.
                    </p>
                    <p className="mb-3">
                      <strong>Bientôt disponible sur Google</strong> Le référencement est en cours :
                      le site apparaîtra bientôt dans les résultats de recherche.
                    </p>
                    <p className="mb-0">
                      <strong>Merci pour votre soutien !</strong> Nous sommes vraiment contents que
                      vous utilisiez le site, car chaque visite, chaque partage et chaque retour
                      nous aide énormément à faire évoluer et grandir Nocturia. Merci de faire
                      partie de l'aventure !
                    </p>
                  </div>
                  <button
                    onClick={() => setExpanded(false)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Voir moins <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
