export interface DeviceDetectionInput {
  userAgent: string;
  viewportWidth: number;
  viewportHeight: number;
  coarsePointer: boolean;
  maxTouchPoints: number;
}

export interface DeviceCapabilities {
  isSmartTV: boolean;
  isMobileDevice: boolean;
  canUseTvMode: boolean;
  detectedTvPlatform: string | null;
}

const SMART_TV_PATTERNS: readonly { pattern: RegExp; label: string }[] = [
  {
    pattern: /\b(Android TV|GoogleTV|ADT-\d|SHIELD Android TV|BRAVIA|MIBOX|MiTV)\b/i,
    label: "Android TV",
  },
  { pattern: /\b(Tizen|SMART-TV|SmartTV)\b/i, label: "Samsung Tizen TV" },
  { pattern: /\b(Web0S|webOS|NetCast|LGE)\b/i, label: "LG webOS" },
  { pattern: /\b(AFT[A-Z0-9]+|FireTV|Fire TV)\b/i, label: "Amazon Fire TV" },
  { pattern: /\b(PlayStation|PS4|PS5)\b/i, label: "PlayStation" },
  { pattern: /\b(Xbox)\b/i, label: "Xbox" },
  { pattern: /\b(AppleTV|Apple TV)\b/i, label: "Apple TV" },
  { pattern: /\b(HbbTV|Viera|Roku|CrKey|Opera TV|TV Safari)\b/i, label: "Smart TV" },
];

const MOBILE_UA_PATTERN =
  /\b(iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini|Mobile Safari)\b/i;

const TABLET_MOBILE_UA_PATTERN = /\b(iPad|Android(?!.*TV))\b/i;

export function detectDeviceCapabilities(input: DeviceDetectionInput): DeviceCapabilities {
  const ua = input.userAgent || "";
  let detectedTvPlatform: string | null = null;

  for (const entry of SMART_TV_PATTERNS) {
    if (entry.pattern.test(ua)) {
      detectedTvPlatform = entry.label;
      break;
    }
  }

  const isSmartTV = detectedTvPlatform !== null;
  if (isSmartTV) {
    return {
      isSmartTV: true,
      isMobileDevice: false,
      canUseTvMode: true,
      detectedTvPlatform,
    };
  }

  const isMobileUA = MOBILE_UA_PATTERN.test(ua);
  const isNarrowViewport = input.viewportWidth > 0 && input.viewportWidth < 900;
  const isTouchFirstDevice =
    input.coarsePointer && (input.viewportWidth < 1200 || input.maxTouchPoints > 0);
  const isTouchTablet = TABLET_MOBILE_UA_PATTERN.test(ua) && input.coarsePointer;

  const isMobileDevice = isMobileUA || isNarrowViewport || isTouchFirstDevice || isTouchTablet;

  return {
    isSmartTV: false,
    isMobileDevice,
    canUseTvMode: !isMobileDevice,
    detectedTvPlatform: null,
  };
}

export function readBrowserDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === "undefined") {
    return {
      isSmartTV: false,
      isMobileDevice: false,
      canUseTvMode: false,
      detectedTvPlatform: null,
    };
  }

  const coarsePointer =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: coarse)").matches
      : false;

  return detectDeviceCapabilities({
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    coarsePointer,
    maxTouchPoints: typeof navigator !== "undefined" ? (navigator.maxTouchPoints ?? 0) : 0,
  });
}

export type TVUiScale = "standard" | "large" | "xlarge";
export type TVOverscanPadding = 0 | 16 | 32 | 48;
export type TVPanelExpandMode = "focus-delay" | "manual";
export type TVSubtitleStyle = "classic" | "cinema" | "high-contrast";
export type TVSubtitleSize = "normal" | "large" | "xlarge";
export type TVNightDimmer = 0 | 15 | 30 | 45;
export type TVScreensaverTimeoutMin = 0 | 2 | 5 | 10;

export interface TVSettings {
  tvMode: boolean;
  performanceMode: boolean;
  overscanPadding: TVOverscanPadding;
  uiScale: TVUiScale;
  subtitleStyle: TVSubtitleStyle;
  subtitleSize: TVSubtitleSize;
  soundEffects: boolean;
  panelExpandMode: TVPanelExpandMode;
  panelExpandDelayMs: 350 | 600 | 900;
  showClock: boolean;
  nightDimmer: TVNightDimmer;
  screensaverTimeoutMin: TVScreensaverTimeoutMin;
  autoPromptDismissed: boolean;
}

export const DEFAULT_TV_SETTINGS: TVSettings = {
  tvMode: false,
  performanceMode: false,
  overscanPadding: 16,
  uiScale: "standard",
  subtitleStyle: "cinema",
  subtitleSize: "large",
  soundEffects: true,
  panelExpandMode: "focus-delay",
  panelExpandDelayMs: 600,
  showClock: true,
  nightDimmer: 0,
  screensaverTimeoutMin: 5,
  autoPromptDismissed: false,
};

export const TV_SETTINGS_STORAGE_KEY = "nocturia:tv-settings.v1";

export function normalizeTVSettings(raw: unknown): TVSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_TV_SETTINGS };
  const s = raw as Partial<Record<keyof TVSettings, unknown>>;

  const overscan =
    s.overscanPadding === 0 ||
    s.overscanPadding === 16 ||
    s.overscanPadding === 32 ||
    s.overscanPadding === 48
      ? s.overscanPadding
      : DEFAULT_TV_SETTINGS.overscanPadding;

  const uiScale: TVUiScale =
    s.uiScale === "standard" || s.uiScale === "large" || s.uiScale === "xlarge"
      ? s.uiScale
      : DEFAULT_TV_SETTINGS.uiScale;

  const subtitleStyle: TVSubtitleStyle =
    s.subtitleStyle === "classic" ||
    s.subtitleStyle === "cinema" ||
    s.subtitleStyle === "high-contrast"
      ? s.subtitleStyle
      : DEFAULT_TV_SETTINGS.subtitleStyle;

  const subtitleSize: TVSubtitleSize =
    s.subtitleSize === "normal" || s.subtitleSize === "large" || s.subtitleSize === "xlarge"
      ? s.subtitleSize
      : DEFAULT_TV_SETTINGS.subtitleSize;

  const panelExpandMode: TVPanelExpandMode =
    s.panelExpandMode === "focus-delay" || s.panelExpandMode === "manual"
      ? s.panelExpandMode
      : DEFAULT_TV_SETTINGS.panelExpandMode;

  const panelExpandDelayMs: 350 | 600 | 900 =
    s.panelExpandDelayMs === 350 || s.panelExpandDelayMs === 600 || s.panelExpandDelayMs === 900
      ? s.panelExpandDelayMs
      : DEFAULT_TV_SETTINGS.panelExpandDelayMs;

  const nightDimmer: TVNightDimmer =
    s.nightDimmer === 0 || s.nightDimmer === 15 || s.nightDimmer === 30 || s.nightDimmer === 45
      ? s.nightDimmer
      : DEFAULT_TV_SETTINGS.nightDimmer;

  const screensaverTimeoutMin: TVScreensaverTimeoutMin =
    s.screensaverTimeoutMin === 0 ||
    s.screensaverTimeoutMin === 2 ||
    s.screensaverTimeoutMin === 5 ||
    s.screensaverTimeoutMin === 10
      ? s.screensaverTimeoutMin
      : DEFAULT_TV_SETTINGS.screensaverTimeoutMin;

  return {
    tvMode: typeof s.tvMode === "boolean" ? s.tvMode : DEFAULT_TV_SETTINGS.tvMode,
    performanceMode:
      typeof s.performanceMode === "boolean"
        ? s.performanceMode
        : DEFAULT_TV_SETTINGS.performanceMode,
    overscanPadding: overscan,
    uiScale,
    subtitleStyle,
    subtitleSize,
    soundEffects:
      typeof s.soundEffects === "boolean" ? s.soundEffects : DEFAULT_TV_SETTINGS.soundEffects,
    panelExpandMode,
    panelExpandDelayMs,
    showClock: typeof s.showClock === "boolean" ? s.showClock : DEFAULT_TV_SETTINGS.showClock,
    nightDimmer,
    screensaverTimeoutMin,
    autoPromptDismissed:
      typeof s.autoPromptDismissed === "boolean"
        ? s.autoPromptDismissed
        : DEFAULT_TV_SETTINGS.autoPromptDismissed,
  };
}
