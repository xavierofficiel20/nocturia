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
    <div className="pointer-events-auto fixed bottom-[72px] inset-x-3 z-40 lg:inset-x-auto lg:bottom-5 lg:left-5 lg:w-[calc(100%-2rem)] lg:max-w-md">
      <div className="relative rounded-2xl border border-border bg-popover/96 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.45)] backdrop-blur-md">
        {!expanded ? (
          <>
            {/* Mobile compact single-line bar (<= 44px) so it never blocks page buttons */}
            <div className="flex h-11 items-center gap-2.5 px-3.5 lg:hidden">
              <AlertCircle className="h-4 w-4 shrink-0 text-primary" />
              <p className="min-w-0 flex-1 truncate text-xs font-medium text-foreground/90">
                Nocturia · 100 % gratuit &amp; indépendant
              </p>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary/14 px-2.5 text-[11px] font-semibold text-primary whitespace-nowrap"
              >
                Infos <ChevronDown className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Fermer le bandeau d'information"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Desktop card (unchanged) */}
            <div className="hidden p-4 lg:block">
              <button
                type="button"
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
                    <p className="mb-2 line-clamp-2">
                      <strong className="text-foreground/90">
                        Un projet indépendant et 100 % gratuit.
                      </strong>{" "}
                      Nocturia est mené par une seule personne : un lecteur d&apos;animés clair,
                      gratuit, sans abonnement ni frais cachés.
                    </p>
                    <button
                      type="button"
                      onClick={() => setExpanded(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Voir plus <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="p-4">
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fermer le bandeau d'information"
              className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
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
                  <div className="max-h-[55vh] overflow-y-auto pr-2">
                    <p className="mb-3">
                      <strong>Un projet indépendant et 100 % gratuit</strong> Nocturia est mené par
                      une seule personne : un lecteur d&apos;animés clair, gratuit, sans abonnement
                      ni frais cachés. Tout repose sur des services et hébergements gratuits, ce qui
                      permet de garder l&apos;accès libre.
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
                      partie de l&apos;aventure !
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Voir moins <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
