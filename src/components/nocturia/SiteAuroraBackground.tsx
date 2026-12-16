import { useMemo } from "react";
import { AuroraBubbles } from "@/components/ui/aurora-bubbles";
import { resolveSiteAuroraConfig } from "@/lib/aurora-theme";
import { useThemePreferences } from "@/lib/theme";

export function SiteAuroraBackground() {
  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const hwOff = effectiveHardwareAcceleration === "off";

  const config = useMemo(
    () =>
      resolveSiteAuroraConfig({
        theme: preferences.theme,
        customAccent: preferences.customAccent,
        surfaceMood: preferences.surfaceMood,
        auroraBackground: preferences.auroraBackground,
        auroraIntensity: preferences.auroraIntensity,
        auroraSpeed: preferences.auroraSpeed,
        auroraInteractive: preferences.auroraInteractive && !hwOff,
        cinemaMode: preferences.cinemaMode,
        reducedMotion: preferences.reducedMotion || hwOff,
        dataSaver: preferences.dataSaver,
      }),
    [
      preferences.theme,
      preferences.customAccent,
      preferences.surfaceMood,
      preferences.auroraBackground,
      preferences.auroraIntensity,
      preferences.auroraSpeed,
      preferences.auroraInteractive,
      preferences.cinemaMode,
      preferences.reducedMotion,
      preferences.dataSaver,
      hwOff,
    ],
  );

  if (!config.enabled) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="site-aurora-background"
      data-aurora-theme={preferences.theme}
      data-aurora-intensity={preferences.auroraIntensity}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden [contain:strict]"
    >
      <AuroraBubbles
        colors={config.colors}
        baseColor={config.baseColor}
        speed={config.speed}
        blur={config.blur}
        paused={config.paused}
        interactive={config.interactive}
        layerOpacity={config.layerOpacity}
        dotOpacity={config.dotOpacity}
        lightSurface={config.isLightCanvas}
        trackWindowPointer
      />
    </div>
  );
}
