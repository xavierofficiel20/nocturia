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

const SITE_STATUS_TTL_MS = 60_000;
const SITE_STATUS_RATE_LIMIT_MS = 60_000;

let sharedSiteStatusPromise: Promise<Record<string, unknown> | null> | null = null;
let cachedSiteStatusData: Record<string, unknown> | null = null;
let lastSiteStatusFetchAt = 0;
let siteStatusRateLimitedUntil = 0;

async function fetchSharedSiteStatus(force = false): Promise<Record<string, unknown> | null> {
  const now = Date.now();
  if (now < siteStatusRateLimitedUntil) {
    return cachedSiteStatusData;
  }
  if (!force && cachedSiteStatusData && now - lastSiteStatusFetchAt < SITE_STATUS_TTL_MS) {
    return cachedSiteStatusData;
  }
  if (!force && sharedSiteStatusPromise) {
    return sharedSiteStatusPromise;
  }

  const run = (async () => {
    try {
      const response = await fetch("/api/site/status", {
        cache: "no-store",
        credentials: "include",
      });
      lastSiteStatusFetchAt = Date.now();
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        const cooldown =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : SITE_STATUS_RATE_LIMIT_MS;
        siteStatusRateLimitedUntil = Date.now() + cooldown;
        return cachedSiteStatusData;
      }
      if (!response.ok) return cachedSiteStatusData;
      const payload = (await response.json()) as Record<string, unknown>;
      cachedSiteStatusData = payload;
      return payload;
    } catch {
      return cachedSiteStatusData;
    } finally {
      sharedSiteStatusPromise = null;
    }
  })();

  sharedSiteStatusPromise = run;
  return run;
}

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
  const mountedRef = useRef(true);

  const refreshSiteConfig = useCallback(async (force = false) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const seq = ++requestSeqRef.current;
    const data = await fetchSharedSiteStatus(force);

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
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    void refreshSiteConfig(false);
  }, [pathname, refreshSiteConfig]);

  useEffect(() => {
    const onConfigUpdated = () => {
      cachedSiteStatusData = null;
      lastSiteStatusFetchAt = 0;
      void refreshSiteConfig(true);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshSiteConfig(false);
      }
    };
    window.addEventListener("nocturia:site-config-updated", onConfigUpdated);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("nocturia:site-config-updated", onConfigUpdated);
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
