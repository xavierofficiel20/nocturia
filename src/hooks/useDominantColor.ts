import { useEffect, useState } from "react";
import {
  buildFallbackPalette,
  extractDominantPaletteFromUrl,
  getCachedPalette,
  type DynamicPanelPalette,
} from "@/lib/tv-color";

export function useDominantColor(
  imageUrl: string | null | undefined,
  fallbackHex?: string | null,
  seedKey?: string | number,
  enabled = true,
): DynamicPanelPalette {
  const [palette, setPalette] = useState<DynamicPanelPalette>(() => {
    if (imageUrl) {
      const cached = getCachedPalette(imageUrl);
      if (cached) return cached;
    }
    return buildFallbackPalette(fallbackHex, seedKey ?? imageUrl ?? "nocturia");
  });

  useEffect(() => {
    if (!enabled) return;
    if (!imageUrl) {
      setPalette(buildFallbackPalette(fallbackHex, seedKey));
      return;
    }
    const cached = getCachedPalette(imageUrl);
    if (cached) {
      setPalette(cached);
      return;
    }

    let cancelled = false;
    void extractDominantPaletteFromUrl(imageUrl, fallbackHex, seedKey).then((resolved) => {
      if (!cancelled) setPalette(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, fallbackHex, imageUrl, seedKey]);

  return palette;
}
