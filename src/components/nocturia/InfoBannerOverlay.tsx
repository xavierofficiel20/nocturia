import { useEffect, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, X } from "lucide-react";

const DISMISSED_KEY = "nocturia_info_banner_dismissed";

export function InfoBannerOverlay() {
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISSED_KEY) === "1");
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  };

  if (dismissed) return null;

  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl pointer-events-auto">
      <div className="border border-red-500/80 bg-neutral-950/95 backdrop-blur-md shadow-[0_0_25px_rgba(239,68,68,0.2)] rounded-xl p-4 sm:p-5">
        <button
          onClick={handleDismiss}
          aria-label="Fermer le bandeau d'information"
          className="absolute top-2 right-2 p-1 text-neutral-400 hover:text-red-400 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
          <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
          <div className="flex flex-col gap-2">
            <h3 className="font-bold text-foreground text-sm sm:text-base">
              Information importante — Nocturia
            </h3>
            <div className="text-sm text-muted-foreground leading-relaxed">
              {!expanded ? (
                <>
                  <p className="line-clamp-2 mb-3">
                    <strong>Un projet indépendant et 100 % gratuit</strong> Nocturia a été créé avec
                    un objectif simple : vous offrir une plateforme de streaming d'animés moderne,
                    propre et entièrement gratuite, sans abonnement ni frais cachés. Pour maintenir
                    cette gratuité totale, l'ensemble du site repose exclusivement sur des services,
                    hébergements et APIs gratuits.
                  </p>
                  <button
                    onClick={() => setExpanded(true)}
                    className="text-sm text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                  >
                    Voir plus <ChevronDown className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <div className="max-h-[70vh] overflow-y-auto pr-2">
                    <p className="mb-3">
                      <strong>Un projet indépendant et 100 % gratuit</strong> Nocturia a été créé
                      avec un objectif simple : vous offrir une plateforme de streaming d'animés
                      moderne, propre et entièrement gratuite, sans abonnement ni frais cachés. Pour
                      maintenir cette gratuité totale, l'ensemble du site repose exclusivement sur
                      des services, hébergements et APIs gratuits.
                    </p>
                    <p className="mb-3">
                      <strong>Ce que cela implique au quotidien</strong> L'utilisation de solutions
                      gratuites peut parfois entraîner de légers temps de chargement, des limites
                      temporaires ou de petites perturbations techniques lors des pics d'affluence.
                      Nous travaillons activement chaque jour pour optimiser la plateforme, corriger
                      les bugs rapidement et améliorer votre expérience de visionnage.
                    </p>
                    <p className="mb-3">
                      <strong>Bientôt disponible sur Google</strong> Nous sommes actuellement en
                      cours de référencement : très prochainement, Nocturia sera officiellement
                      indexé sur Google afin que vous puissiez retrouver le site encore plus
                      facilement depuis vos recherches.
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
                    className="mt-2 text-sm text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                  >
                    Voir moins <ChevronUp className="h-4 w-4" />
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
