import { describe, expect, it } from "vitest";
import { getDefaultFeatureValues } from "./admin-features";
import {
  buildPublicSiteConfig,
  DEFAULT_PUBLIC_SITE_CONFIG,
  sanitizeAnnouncementUrl,
  sanitizeDiscordInviteCode,
  sanitizeDiscordUrl,
} from "./admin-site-config";

describe("admin-site-config", () => {
  it("builds safe default public config matching defaults", () => {
    const built = buildPublicSiteConfig(getDefaultFeatureValues());
    expect(built).toEqual(DEFAULT_PUBLIC_SITE_CONFIG);
    expect(built.announcementEnabled).toBe(false);
    expect(built.aiEnabled).toBe(true);
    expect(built.catalogEnableGamesPage).toBe(true);
  });

  it("applies announcement, seasonal snow, AI, and catalog options cleanly", () => {
    const values = {
      ...getDefaultFeatureValues(),
      comm_announcement_enabled: true,
      comm_announcement_title: "Maintenance ce soir",
      comm_announcement_body: "Redémarrage rapide à 23h.",
      comm_announcement_severity: "warning",
      comm_announcement_cta_label: "Voir Discord",
      comm_announcement_cta_url: "/ia",
      site_enable_christmas_snow: true,
      ai_enabled_global: false,
      ai_require_auth_for_chat: true,
      catalog_enable_games_page: false,
      catalog_show_anilist_scores: false,
    };

    const config = buildPublicSiteConfig(values);
    expect(config.announcementEnabled).toBe(true);
    expect(config.announcementTitle).toBe("Maintenance ce soir");
    expect(config.announcementSeverity).toBe("warning");
    expect(config.announcementCtaUrl).toBe("/ia");
    expect(config.enableChristmasSnow).toBe(true);
    expect(config.aiEnabled).toBe(false);
    expect(config.aiRequireAuth).toBe(true);
    expect(config.catalogEnableGamesPage).toBe(false);
    expect(config.catalogShowAnilistScores).toBe(false);
  });

  it("rejects dangerous URL schemes and protocol-relative open redirects", () => {
    expect(sanitizeAnnouncementUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeAnnouncementUrl("data:text/html,<script>alert(1)</script>")).toBe("");
    expect(sanitizeAnnouncementUrl("//evil.example/phish")).toBe("");
    expect(sanitizeAnnouncementUrl("/catalogue")).toBe("/catalogue");
    expect(sanitizeAnnouncementUrl("https://nocturia.fr/news")).toBe("https://nocturia.fr/news");

    expect(sanitizeDiscordUrl("javascript:alert(1)")).toBe("https://discord.gg/B2umQkPBFS");
    expect(sanitizeDiscordUrl("http://discord.gg/test")).toBe("https://discord.gg/B2umQkPBFS");
    expect(sanitizeDiscordUrl("https://discord.gg/nocturia")).toBe("https://discord.gg/nocturia");

    expect(sanitizeDiscordInviteCode("ab!@#C-123")).toBe("abC-123");
    expect(sanitizeDiscordInviteCode("   ")).toBe("B2umQkPBFS");
  });
});
