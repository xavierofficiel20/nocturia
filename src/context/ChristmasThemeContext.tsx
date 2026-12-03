import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ChristmasMode = "full" | "subtle" | "off";

const STORAGE_KEY = "nocturia_christmas_mode";

export interface ChristmasThemeContextValue {
  mode: ChristmasMode;
  setMode: (mode: ChristmasMode) => void;
  isFull: boolean;
  isSubtle: boolean;
  isOff: boolean;
  prefersReducedMotion: boolean;
}

const DEFAULT_MODE: ChristmasMode = "full";

export const ChristmasThemeContext =
  createContext<ChristmasThemeContextValue>({
    mode: DEFAULT_MODE,
    setMode: () => {},
    isFull: true,
    isSubtle: false,
    isOff: false,
    prefersReducedMotion: false,
  });

export function ChristmasThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  // SSR-safe: default to "full" on the server, sync with localStorage on client
  const [mode, setModeState] = useState<ChristmasMode>(DEFAULT_MODE);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    // Read preference from localStorage only on the client
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "full" || saved === "subtle" || saved === "off") {
      setModeState(saved);
    }

    // Respect OS-level reduced motion preference
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(media.matches);
    const handler = () => setPrefersReducedMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const setMode = useCallback((next: ChristmasMode) => {
    setModeState(next);
    localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<ChristmasThemeContextValue>(
    () => ({
      mode,
      setMode,
      isFull: mode === "full",
      isSubtle: mode === "subtle",
      isOff: mode === "off",
      prefersReducedMotion,
    }),
    [mode, prefersReducedMotion],
  );

  return (
    <ChristmasThemeContext.Provider value={value}>{children}</ChristmasThemeContext.Provider>
  );
}

export const useChristmasTheme = () => useContext(ChristmasThemeContext);
