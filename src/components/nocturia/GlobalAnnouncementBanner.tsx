import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Info, Megaphone, X } from "lucide-react";
import { useSiteConfig } from "@/lib/site-config";

const DISMISS_STORAGE_KEY = "nocturia:announcement-dismissed-sig";

export function GlobalAnnouncementBanner() {
  const { siteConfig } = useSiteConfig();
  const router = useRouter();
  const [dismissedSig, setDismissedSig] = useState<string | null>(null);

  const signature = `${siteConfig.announcementSeverity}|${siteConfig.announcementTitle}|${siteConfig.announcementBody}|${siteConfig.announcementCtaUrl}`;

  useEffect(() => {
    try {
      setDismissedSig(sessionStorage.getItem(DISMISS_STORAGE_KEY));
    } catch {
      setDismissedSig(null);
    }
  }, [signature]);

  if (!siteConfig.announcementEnabled) return null;
  if (!siteConfig.announcementTitle.trim() && !siteConfig.announcementBody.trim()) return null;
  if (siteConfig.announcementDismissible && dismissedSig === signature) return null;

  const toneStyles: Record<string, string> = {
    info: "border-sky-400/30 bg-[#0d1422]/94 text-sky-100",
    success: "border-emerald-400/30 bg-[#0c1b16]/94 text-emerald-100",
    warning: "border-amber-400/35 bg-[#1b160b]/94 text-amber-100",
    critical: "border-red-500/40 bg-[#1e0d11]/94 text-red-100",
  };

  const renderIcon = () => {
    switch (siteConfig.announcementSeverity) {
      case "success":
        return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />;
      case "warning":
        return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />;
      case "critical":
        return <Megaphone className="h-4 w-4 shrink-0 text-red-300" />;
      default:
        return <Info className="h-4 w-4 shrink-0 text-sky-300" />;
    }
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, signature);
    } catch {
      /* ignore */
    }
    setDismissedSig(signature);
  };

  const ctaUrl = siteConfig.announcementCtaUrl;
  const ctaLabel = siteConfig.announcementCtaLabel.trim();

  return (
    <div
      role="region"
      aria-label="Annonce communautaire"
      data-testid="global-announcement-banner"
      className="pointer-events-none relative z-40 -mb-10 px-4 pt-[68px] sm:px-6 lg:fixed lg:inset-x-0 lg:top-[68px] lg:mb-0 lg:pt-0"
    >
      <div
        className={`pointer-events-auto mx-auto flex max-w-4xl items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] backdrop-blur-md sm:items-center sm:px-4 ${
          toneStyles[siteConfig.announcementSeverity] ?? toneStyles["info"]
        }`}
      >
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="mt-0.5 shrink-0 sm:mt-0">{renderIcon()}</span>
          <div className="min-w-0">
            {siteConfig.announcementTitle ? (
              <p className="font-semibold leading-snug">{siteConfig.announcementTitle}</p>
            ) : null}
            {siteConfig.announcementBody ? (
              <p className="mt-0.5 line-clamp-2 leading-snug opacity-85">
                {siteConfig.announcementBody}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {ctaLabel && ctaUrl ? (
            ctaUrl.startsWith("/") ? (
              <button
                type="button"
                onClick={() => void router.history.push(ctaUrl)}
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-white/20"
              >
                {ctaLabel}
              </button>
            ) : (
              <a
                href={ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-white/20"
              >
                {ctaLabel}
              </a>
            )
          ) : null}

          {siteConfig.announcementDismissible ? (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fermer l'annonce"
              className="grid h-6 w-6 place-items-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
