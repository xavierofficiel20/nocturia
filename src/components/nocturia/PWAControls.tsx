"use client";

import { useEffect, useState } from "react";
import { Download, Share, WifiOff, X } from "lucide-react";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { cn } from "@/lib/utils";

export function PWAInstallButton({
  className,
  onClickAfter,
}: {
  className?: string;
  onClickAfter?: () => void;
}) {
  const { canInstall, hasNativePrompt, isIos, isInstalled, promptInstall } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled || !canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
      onClickAfter?.();
    } else if (isIos) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={cn(
          "flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-primary transition-colors hover:bg-white/[0.07]",
          className,
        )}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Installer l'app Nocturia</span>
      </button>

      {iosGuideOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Installer Nocturia sur iOS"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosGuideOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#101016] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-medium text-foreground">
                Installer Nocturia sur iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Fermer"
                className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              <li className="flex items-start gap-2">
                <span className="font-mono text-primary">1.</span>
                <span>
                  Appuie sur l'icône <Share className="mx-1 inline h-3.5 w-3.5 text-foreground" />
                  <strong className="text-foreground">Partager</strong> dans Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono text-primary">2.</span>
                <span>
                  Sélectionne <strong className="text-foreground">Sur l'écran d'accueil</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono text-primary">3.</span>
                <span>
                  Valide pour lancer Nocturia en plein écran comme une application native.
                </span>
              </li>
            </ol>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function OfflineIndicator() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOffline(!window.navigator.onLine);
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-400/35 bg-[#121018]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
      <span>Mode hors-ligne — certaines pages et listes restent accessibles</span>
    </div>
  );
}
