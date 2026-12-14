import { useEffect, useState } from "react";
import { Info, ChevronUp, X } from "lucide-react";
import { useThemePreferences } from "@/lib/theme";

const DISMISSED_KEY = "nocturia_info_banner_dismissed_v2";

export function InfoBannerOverlay() {
  const { preferences } = useThemePreferences();
  const [dismissed, setDismissed] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    try {
      setDismissed(
        localStorage.getItem(DISMISSED_KEY) === "1" ||
          sessionStorage.getItem("nocturia_info_banner_dismissed") === "1",
      );
    } catch {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setDismissed(true);
  };

  if (dismissed || !preferences.showInfoBanner) return null;

  return (
    <div className="pointer-events-auto fixed bottom-[76px] left-3 z-40 max-w-[calc(100vw-1.5rem)] lg:bottom-5 lg:left-5">
      {!expanded ? (
        <div className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.1] bg-popover/90 pl-3 pr-1.5 text-xs text-muted-foreground shadow-[0_12px_32px_-12px_rgba(0,0,0,0.75)] backdrop-blur-md">
          <Info className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate font-medium text-foreground/85">
            Nocturia · 100 % gratuit &amp; indépendant
          </span>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/15"
          >
            Infos
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fermer le bandeau d'information"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="relative w-full max-w-sm rounded-2xl border border-white/[0.1] bg-popover/96 p-4 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)] backdrop-blur-md">
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fermer le bandeau d'information"
            className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="flex items-start gap-2.5 pr-6">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <h3 className="text-sm font-semibold text-foreground">À propos de Nocturia</h3>
              <p>
                <strong className="text-foreground/90">Projet indépendant et 100 % gratuit.</strong>{" "}
                Un lecteur d&apos;animés clair, libre et sans abonnement, maintenu au fil des
                retours de la communauté.
              </p>
              <p>
                Les hébergements gratuits peuvent parfois ralentir aux heures de pointe — merci pour
                votre soutien et vos retours !
              </p>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Réduire <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
