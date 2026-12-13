import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_PUBLIC_SITE_CONFIG, type PublicSiteConfig } from "./admin-site-config";

export interface PublicSiteStatus {
  isLocked: boolean;
  reasonType: string;
  reasonTitle: string;
  reasonMessage: string;
  updatedAt: string | null;
}

export const DEFAULT_PUBLIC_SITE_STATUS: PublicSiteStatus = {
  isLocked: false,
  reasonType: "maintenance",
  reasonTitle: "Site en maintenance",
  reasonMessage: "Nocturia est temporairement indisponible.",
  updatedAt: null,
};

interface SiteConfigContextValue {
  siteStatus: PublicSiteStatus;
  siteConfig: PublicSiteConfig;
  loaded: boolean;
  refreshSiteConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  siteStatus: DEFAULT_PUBLIC_SITE_STATUS,
  siteConfig: DEFAULT_PUBLIC_SITE_CONFIG,
  loaded: false,
  refreshSiteConfig: async () => {},
});

export function SiteConfigProvider({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const [siteStatus, setSiteStatus] = useState<PublicSiteStatus>(DEFAULT_PUBLIC_SITE_STATUS);
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfig>(DEFAULT_PUBLIC_SITE_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const requestSeqRef = useRef(0);

  const refreshSiteConfig = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const response = await fetch("/api/site/status", {
        cache: "no-store",
        credentials: "include",
      });
      if (!response.ok) return;
      const data = await response.json();
      if (seq !== requestSeqRef.current) return;

      setSiteStatus({
        isLocked: Boolean(data.isLocked),
        reasonType: typeof data.reasonType === "string" ? data.reasonType : "maintenance",
        reasonTitle:
          typeof data.reasonTitle === "string" ? data.reasonTitle : "Site en maintenance",
        reasonMessage:
          typeof data.reasonMessage === "string"
            ? data.reasonMessage
            : "Nocturia est temporairement indisponible.",
        updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null,
      });

      if (data.siteConfig && typeof data.siteConfig === "object") {
        setSiteConfig({
          ...DEFAULT_PUBLIC_SITE_CONFIG,
          ...(data.siteConfig as Partial<PublicSiteConfig>),
        });
      }
      setLoaded(true);
    } catch (error) {
      console.error("[SiteConfig] Impossible de charger la configuration du site:", error);
    }
  }, []);

  useEffect(() => {
    void refreshSiteConfig();
  }, [pathname, refreshSiteConfig]);

  useEffect(() => {
    const onConfigUpdated = () => {
      void refreshSiteConfig();
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshSiteConfig();
      }
    };
    window.addEventListener("nocturia:site-config-updated", onConfigUpdated);
    window.addEventListener("focus", onConfigUpdated);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    return () => {
      window.removeEventListener("nocturia:site-config-updated", onConfigUpdated);
      window.removeEventListener("focus", onConfigUpdated);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
    };
  }, [refreshSiteConfig]);

  const value = useMemo<SiteConfigContextValue>(
    () => ({
      siteStatus,
      siteConfig,
      loaded,
      refreshSiteConfig,
    }),
    [loaded, refreshSiteConfig, siteConfig, siteStatus],
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext);
}
