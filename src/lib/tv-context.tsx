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
import {
  DEFAULT_TV_SETTINGS,
  normalizeTVSettings,
  readBrowserDeviceCapabilities,
  TV_SETTINGS_STORAGE_KEY,
  type DeviceCapabilities,
  type TVSettings,
} from "@/lib/tv-utils";
import { playTVSound } from "@/lib/tv-audio";

export interface TVContextHint {
  key: string;
  label: string;
}

export const DEFAULT_TV_HINTS: readonly TVContextHint[] = [
  { key: "OK", label: "Ouvrir" },
  { key: "◄ ► ▲ ▼", label: "Naviguer" },
  { key: "Retour", label: "Sidebar" },
  { key: "M", label: "Menu rapide" },
];

interface TVContextValue {
  device: DeviceCapabilities;
  settings: TVSettings;
  isTVMode: boolean;
  canUseTvMode: boolean;
  sidebarExpanded: boolean;
  setSidebarExpanded: (expanded: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  quickMenuOpen: boolean;
  setQuickMenuOpen: (open: boolean) => void;
  screensaverActive: boolean;
  setScreensaverActive: (active: boolean) => void;
  isOffline: boolean;
  contextHints: readonly TVContextHint[];
  setContextHints: (hints: readonly TVContextHint[]) => void;
  updateSettings: (patch: Partial<TVSettings>) => void;
  enableTVMode: () => void;
  disableTVMode: () => void;
  toggleTVMode: () => void;
  playSound: (type: "move" | "select" | "back" | "expand") => void;
  activeFocusTrap: string | null;
  pushFocusTrap: (trapId: string) => void;
  popFocusTrap: (trapId: string) => void;
  rememberSectionFocus: (sectionId: string, elementId: string) => void;
  getRememberedSectionFocus: (sectionId: string) => string | null;
  focusSidebar: () => void;
  registerSidebarFocusFn: (fn: (() => void) | null) => void;
  touchActivity: () => void;
}

const TVContext = createContext<TVContextValue | null>(null);

function loadStoredSettings(): TVSettings {
  if (typeof window === "undefined") return { ...DEFAULT_TV_SETTINGS };
  try {
    const raw = window.localStorage.getItem(TV_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TV_SETTINGS };
    return normalizeTVSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TV_SETTINGS };
  }
}

export function TVProvider({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState<DeviceCapabilities>({
    isSmartTV: false,
    isMobileDevice: false,
    canUseTvMode: false,
    detectedTvPlatform: null,
  });
  const [settings, setSettings] = useState<TVSettings>(DEFAULT_TV_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [screensaverActive, setScreensaverActive] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [contextHints, setContextHints] = useState<readonly TVContextHint[]>(DEFAULT_TV_HINTS);
  const [focusTraps, setFocusTraps] = useState<string[]>([]);

  const sectionMemoryRef = useRef<Map<string, string>>(new Map());
  const sidebarFocusFnRef = useRef<(() => void) | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  // Initial client detection + localStorage hydration + Smart TV auto-activation
  useEffect(() => {
    const caps = readBrowserDeviceCapabilities();
    setDevice(caps);
    setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);

    const stored = loadStoredSettings();
    const params = new URLSearchParams(window.location.search);
    const forceTvParam = params.get("tv") === "1";

    let nextSettings = stored;
    if (caps.canUseTvMode) {
      if (forceTvParam && !stored.tvMode) {
        nextSettings = { ...stored, tvMode: true };
      } else if (caps.isSmartTV && !stored.tvMode && !stored.autoPromptDismissed) {
        nextSettings = { ...stored, tvMode: true };
      }
    }

    setSettings(nextSettings);
    setHydrated(true);

    const handleViewportChange = () => {
      setDevice(readBrowserDeviceCapabilities());
    };
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("resize", handleViewportChange, { passive: true });
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Strictly enforce mobile exclusion: even if stored tvMode was true, mobile NEVER renders TV Mode
  const isTVMode = hydrated && device.canUseTvMode && settings.tvMode;

  // Persist settings changes
  const persist = useCallback((next: TVSettings) => {
    try {
      window.localStorage.setItem(TV_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore private browsing / quota failures
    }
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<TVSettings>) => {
      setSettings((prev) => {
        const next = normalizeTVSettings({ ...prev, ...patch });
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const enableTVMode = useCallback(() => {
    if (!device.canUseTvMode) return;
    updateSettings({ tvMode: true });
    setScreensaverActive(false);
    setQuickMenuOpen(false);
    setSearchOpen(false);
  }, [device.canUseTvMode, updateSettings]);

  const disableTVMode = useCallback(() => {
    updateSettings({ tvMode: false, autoPromptDismissed: true });
    setScreensaverActive(false);
    setQuickMenuOpen(false);
    setSearchOpen(false);
    setSidebarExpanded(false);
  }, [updateSettings]);

  const toggleTVMode = useCallback(() => {
    if (!device.canUseTvMode) return;
    if (isTVMode) disableTVMode();
    else enableTVMode();
  }, [device.canUseTvMode, disableTVMode, enableTVMode, isTVMode]);

  const playSound = useCallback(
    (type: "move" | "select" | "back" | "expand") => {
      if (!isTVMode) return;
      playTVSound(type, settings.soundEffects);
    },
    [isTVMode, settings.soundEffects],
  );

  // Sync HTML attributes for 10-Foot UI scaling, performance mode, and overscan
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (isTVMode) {
      root.dataset["tvMode"] = "true";
      root.dataset["tvPerf"] = settings.performanceMode ? "true" : "false";
      root.dataset["tvScale"] = settings.uiScale;
      root.style.setProperty("--tv-overscan", `${settings.overscanPadding}px`);
    } else {
      delete root.dataset["tvMode"];
      delete root.dataset["tvPerf"];
      delete root.dataset["tvScale"];
      root.style.removeProperty("--tv-overscan");
    }
  }, [isTVMode, settings.overscanPadding, settings.performanceMode, settings.uiScale]);

  // Desktop quick shortcut Ctrl+Shift+T to toggle TV mode for testing & power users
  useEffect(() => {
    if (!device.canUseTvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        toggleTVMode();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [device.canUseTvMode, toggleTVMode]);

  // Activity tracking & Ambient Screensaver timer
  const touchActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    setScreensaverActive((wasActive) => (wasActive ? false : wasActive));
  }, []);

  useEffect(() => {
    if (!isTVMode || settings.screensaverTimeoutMin <= 0) {
      setScreensaverActive(false);
      return;
    }

    const onActivity = () => {
      lastActivityRef.current = Date.now();
      setScreensaverActive(false);
    };

    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("wheel", onActivity, { passive: true });

    const interval = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      const thresholdMs = settings.screensaverTimeoutMin * 60_000;
      if (idleMs >= thresholdMs) {
        setScreensaverActive(true);
      }
    }, 5000);

    return () => {
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("wheel", onActivity);
      window.clearInterval(interval);
    };
  }, [isTVMode, settings.screensaverTimeoutMin]);

  const pushFocusTrap = useCallback((trapId: string) => {
    setFocusTraps((prev) => (prev.includes(trapId) ? prev : [...prev, trapId]));
  }, []);

  const popFocusTrap = useCallback((trapId: string) => {
    setFocusTraps((prev) => prev.filter((id) => id !== trapId));
  }, []);

  const activeFocusTrap = focusTraps.length > 0 ? focusTraps[focusTraps.length - 1]! : null;

  const rememberSectionFocus = useCallback((sectionId: string, elementId: string) => {
    sectionMemoryRef.current.set(sectionId, elementId);
  }, []);

  const getRememberedSectionFocus = useCallback((sectionId: string) => {
    return sectionMemoryRef.current.get(sectionId) ?? null;
  }, []);

  const registerSidebarFocusFn = useCallback((fn: (() => void) | null) => {
    sidebarFocusFnRef.current = fn;
  }, []);

  const focusSidebar = useCallback(() => {
    setSidebarExpanded(true);
    window.requestAnimationFrame(() => {
      sidebarFocusFnRef.current?.();
    });
  }, []);

  const value = useMemo<TVContextValue>(
    () => ({
      device,
      settings,
      isTVMode,
      canUseTvMode: device.canUseTvMode,
      sidebarExpanded,
      setSidebarExpanded,
      searchOpen,
      setSearchOpen,
      quickMenuOpen,
      setQuickMenuOpen,
      screensaverActive,
      setScreensaverActive,
      isOffline,
      contextHints,
      setContextHints,
      updateSettings,
      enableTVMode,
      disableTVMode,
      toggleTVMode,
      playSound,
      activeFocusTrap,
      pushFocusTrap,
      popFocusTrap,
      rememberSectionFocus,
      getRememberedSectionFocus,
      focusSidebar,
      registerSidebarFocusFn,
      touchActivity,
    }),
    [
      activeFocusTrap,
      contextHints,
      device,
      disableTVMode,
      enableTVMode,
      focusSidebar,
      getRememberedSectionFocus,
      isOffline,
      isTVMode,
      playSound,
      popFocusTrap,
      pushFocusTrap,
      quickMenuOpen,
      registerSidebarFocusFn,
      rememberSectionFocus,
      screensaverActive,
      searchOpen,
      settings,
      sidebarExpanded,
      toggleTVMode,
      touchActivity,
      updateSettings,
    ],
  );

  return <TVContext.Provider value={value}>{children}</TVContext.Provider>;
}

export function useTV(): TVContextValue {
  const ctx = useContext(TVContext);
  if (!ctx) throw new Error("useTV doit être utilisé dans TVProvider");
  return ctx;
}
