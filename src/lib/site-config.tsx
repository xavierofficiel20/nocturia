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
  const abortRef = useRef<AbortController | null>(null);
  const lastFetchAtRef = useRef(0);
  const mountedRef = useRef(true);

  const refreshSiteConfig = useCallback(async (force = false) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const now = Date.now();
    if (!force && now - lastFetchAtRef.current < 1500) return;
    lastFetchAtRef.current = now;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    const fetchStatus = async () => {
      const response = await fetch("/api/site/status", {
        cache: "no-store",
        credentials: "include",
        signal: controller.signal,
      });
      if (!response.ok) return null;
      return response.json();
    };

    try {
      let data: Record<string, unknown> | null = null;
      try {
        data = (await fetchStatus()) as Record<string, unknown> | null;
      } catch (firstError) {
        if (controller.signal.aborted || !mountedRef.current) return;
        // Une seule nouvelle tentative après une coupure réseau transitoire (ex: redémarrage serveur)
        await new Promise((resolve) => setTimeout(resolve, 750));
        if (controller.signal.aborted || !mountedRef.current || seq !== requestSeqRef.current) {
          return;
        }
        try {
          data = (await fetchStatus()) as Record<string, unknown> | null;
        } catch {
          if (!controller.signal.aborted && mountedRef.current) {
            console.warn(
              "[SiteConfig] Configuration distante temporairement indisponible, valeurs par défaut conservées.",
              firstError instanceof Error ? firstError.message : "",
            );
          }
          return;
        }
      }

      if (!data || !mountedRef.current || seq !== requestSeqRef.current) return;

      setSiteStatus({
        isLocked: Boolean(data["isLocked"]),
        reasonType: typeof data["reasonType"] === "string" ? data["reasonType"] : "maintenance",
        reasonTitle:
          typeof data["reasonTitle"] === "string" ? data["reasonTitle"] : "Site en maintenance",
        reasonMessage:
          typeof data["reasonMessage"] === "string"
            ? data["reasonMessage"]
            : "Nocturia est temporairement indisponible.",
        updatedAt: typeof data["updatedAt"] === "string" ? data["updatedAt"] : null,
      });

      if (data["siteConfig"] && typeof data["siteConfig"] === "object") {
        setSiteConfig({
          ...DEFAULT_PUBLIC_SITE_CONFIG,
          ...(data["siteConfig"] as Partial<PublicSiteConfig>),
        });
      }
      setLoaded(true);
    } catch {
      // Ignorer les annulations lors d'une navigation ou fermeture d'onglet
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    void refreshSiteConfig(true);
  }, [pathname, refreshSiteConfig]);

  useEffect(() => {
    const onConfigUpdated = () => {
      void refreshSiteConfig(true);
    };
    const onFocus = () => {
      void refreshSiteConfig(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshSiteConfig(false);
      }
    };
    window.addEventListener("nocturia:site-config-updated", onConfigUpdated);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("nocturia:site-config-updated", onConfigUpdated);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshSiteConfig]);

  const value = useMemo<SiteConfigContextValue>(
    () => ({
      siteStatus,
      siteConfig,
      loaded,
      refreshSiteConfig: () => refreshSiteConfig(true),
    }),
    [loaded, refreshSiteConfig, siteConfig, siteStatus],
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext);
}
