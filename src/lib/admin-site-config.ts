import { getDefaultFeatureValues, type AdminFeatureValue } from "./admin-features";

export type AnnouncementSeverity = "info" | "success" | "warning" | "critical";
export type CommunityEventMode = "none" | "winter" | "sakura" | "awards";

export interface PublicSiteConfig {
  maintenanceScheduled: boolean;
  maintenanceEtaMin: number;
  readOnlyMode: boolean;
  founderBypassNotice: boolean;
  lockShowDiscord: boolean;
  lockShowFounderLogin: boolean;
  contactDiscordUrl: string;
  enablePwaInstall: boolean;
  enableSeoIndexing: boolean;
  enableCinemaIntro: boolean;
  enableAmbientMusic: boolean;
  enableGlobalShortcuts: boolean;
  enableInfoBanner: boolean;
  enableChristmasSnow: boolean;
  announcementEnabled: boolean;
  announcementTitle: string;
  announcementBody: string;
  announcementSeverity: AnnouncementSeverity;
  announcementCtaLabel: string;
  announcementCtaUrl: string;
  announcementDismissible: boolean;
  discordWidgetEnabled: boolean;
  discordInviteCode: string;
  eventMode: CommunityEventMode;
  footerStatusNote: string;
  changelogVersion: string;
  changelogHeadline: string;
  aiEnabled: boolean;
  aiCompanionEnabled: boolean;
  aiProactiveInsights: boolean;
  aiRequireAuth: boolean;
  aiMarkdownColors: boolean;
  aiReasoningAccordion: boolean;
  aiDefaultModelTier: "fast" | "balanced" | "reasoning";
  catalogEnableGamesPage: boolean;
  catalogEnableVf: boolean;
  catalogEnableVostfr: boolean;
  catalogEnableSeasonal: boolean;
  catalogEnableTrending: boolean;
  catalogEnableMovies: boolean;
  catalogEnableOva: boolean;
  catalogAdultFilterStrict: boolean;
  catalogShowAnilistScores: boolean;
  catalogShowEpisodeCount: boolean;
  catalogShowStudioMeta: boolean;
  catalogEnableIntelPanel: boolean;
  catalogEnableTrailers: boolean;
  catalogPrimarySource: "anilist" | "jikan" | "hybrid";
  catalogStreamProvider: "heiwastream" | "auto_fallback";
  playerDefaultLanguage: "VOSTFR" | "VF";
  playerDefaultWidth: "classic" | "theater";
  playerAutoplayDefault: boolean;
  playerAmbientGlowDefault: boolean;
  playerCinemaModeAvailable: boolean;
  playerKeyboardShortcuts: boolean;
  playerSourceSwitcher: boolean;
  playerMobileGestureBar: boolean;
  playerSkipIntroSec: number;
  playerAutoNextCountdownSec: number;
  allowNewSignups: boolean;
}

const DEFAULT_DISCORD_INVITE_URL = "https://discord.gg/B2umQkPBFS";

export function sanitizeAnnouncementUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}

export function sanitizeDiscordUrl(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_DISCORD_INVITE_URL;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_DISCORD_INVITE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return DEFAULT_DISCORD_INVITE_URL;
  }
  return DEFAULT_DISCORD_INVITE_URL;
}

export function sanitizeDiscordInviteCode(raw: unknown): string {
  if (typeof raw !== "string") return "B2umQkPBFS";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9-]/g, "");
  return cleaned || "B2umQkPBFS";
}

function asBool(value: AdminFeatureValue | undefined, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNum(value: AdminFeatureValue | undefined, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(value: AdminFeatureValue | undefined, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

export function buildPublicSiteConfig(values: Record<string, AdminFeatureValue>): PublicSiteConfig {
  const severityRaw = asStr(values["comm_announcement_severity"], "info");
  const announcementSeverity: AnnouncementSeverity =
    severityRaw === "success" || severityRaw === "warning" || severityRaw === "critical"
      ? severityRaw
      : "info";

  const eventRaw = asStr(values["comm_event_mode"], "none");
  const eventMode: CommunityEventMode =
    eventRaw === "winter" || eventRaw === "sakura" || eventRaw === "awards" ? eventRaw : "none";

  const modelTierRaw = asStr(values["ai_default_model_tier"], "fast");
  const aiDefaultModelTier =
    modelTierRaw === "balanced" || modelTierRaw === "reasoning" ? modelTierRaw : "fast";

  const primarySrcRaw = asStr(values["catalog_primary_source"], "anilist");
  const catalogPrimarySource =
    primarySrcRaw === "jikan" || primarySrcRaw === "hybrid" ? primarySrcRaw : "anilist";

  const streamProvRaw = asStr(values["catalog_stream_provider"], "heiwastream");
  const catalogStreamProvider = streamProvRaw === "auto_fallback" ? "auto_fallback" : "heiwastream";

  const defaultLangRaw = asStr(values["player_default_language"], "VOSTFR");
  const playerDefaultLanguage = defaultLangRaw === "VF" ? "VF" : "VOSTFR";

  const widthRaw = asStr(values["player_default_width"], "classic");
  const playerDefaultWidth = widthRaw === "theater" ? "theater" : "classic";

  const maxChars = Math.max(60, Math.min(500, asNum(values["comm_max_announcement_chars"], 220)));

  return {
    maintenanceScheduled: asBool(values["site_maintenance_scheduled"], false),
    maintenanceEtaMin: asNum(values["site_maintenance_eta_min"], 30),
    readOnlyMode: asBool(values["site_read_only_mode"], false),
    founderBypassNotice: asBool(values["site_founder_bypass_notice"], true),
    lockShowDiscord: asBool(values["site_lock_show_discord"], true),
    lockShowFounderLogin: asBool(values["site_lock_show_founder_login"], true),
    contactDiscordUrl: sanitizeDiscordUrl(values["site_contact_discord_url"]),
    enablePwaInstall: asBool(values["site_enable_pwa_install"], true),
    enableSeoIndexing: asBool(values["site_enable_seo_indexing"], true),
    enableCinemaIntro: asBool(values["site_enable_cinema_intro"], true),
    enableAmbientMusic: asBool(values["site_enable_ambient_music"], true),
    enableGlobalShortcuts: asBool(values["site_enable_global_shortcuts"], true),
    enableInfoBanner: asBool(values["site_enable_info_banner"], true),
    enableChristmasSnow: asBool(values["site_enable_christmas_snow"], false),
    announcementEnabled: asBool(values["comm_announcement_enabled"], false),
    announcementTitle: asStr(
      values["comm_announcement_title"],
      "Nouvelle mise à jour Nocturia disponible",
    ).slice(0, 140),
    announcementBody: asStr(
      values["comm_announcement_body"],
      "Découvrez le nouveau moteur IA rapide et les améliorations du lecteur.",
    ).slice(0, maxChars),
    announcementSeverity,
    announcementCtaLabel: asStr(values["comm_announcement_cta_label"], "En savoir plus").slice(
      0,
      60,
    ),
    announcementCtaUrl: sanitizeAnnouncementUrl(values["comm_announcement_cta_url"]),
    announcementDismissible: asBool(values["comm_announcement_dismissible"], true),
    discordWidgetEnabled: asBool(values["comm_discord_widget_enabled"], true),
    discordInviteCode: sanitizeDiscordInviteCode(values["comm_discord_invite_code"]),
    eventMode,
    footerStatusNote: asStr(
      values["comm_footer_status_note"],
      "Projet indépendant, gratuit et sans publicité intrusive.",
    ).slice(0, 180),
    changelogVersion: asStr(values["comm_changelog_version"], "2.4.0").slice(0, 24),
    changelogHeadline: asStr(values["comm_changelog_headline"], "").slice(0, 200),
    aiEnabled: asBool(values["ai_enabled_global"], true),
    aiCompanionEnabled: asBool(values["ai_companion_widget_enabled"], true),
    aiProactiveInsights: asBool(values["ai_enable_proactive_insights"], true),
    aiRequireAuth: asBool(values["ai_require_auth_for_chat"], false),
    aiMarkdownColors: asBool(values["ai_enable_markdown_colors"], true),
    aiReasoningAccordion: asBool(values["ai_enable_reasoning_accordion"], true),
    aiDefaultModelTier,
    catalogEnableGamesPage: asBool(values["catalog_enable_games_page"], true),
    catalogEnableVf: asBool(values["catalog_enable_vf"], true),
    catalogEnableVostfr: asBool(values["catalog_enable_vostfr"], true),
    catalogEnableSeasonal: asBool(values["catalog_enable_seasonal"], true),
    catalogEnableTrending: asBool(values["catalog_enable_trending"], true),
    catalogEnableMovies: asBool(values["catalog_enable_movies"], true),
    catalogEnableOva: asBool(values["catalog_enable_ova"], true),
    catalogAdultFilterStrict: asBool(values["catalog_adult_filter_strict"], true),
    catalogShowAnilistScores: asBool(values["catalog_show_anilist_scores"], true),
    catalogShowEpisodeCount: asBool(values["catalog_show_episode_count"], true),
    catalogShowStudioMeta: asBool(values["catalog_show_studio_meta"], true),
    catalogEnableIntelPanel: asBool(values["catalog_enable_intel_panel"], true),
    catalogEnableTrailers: asBool(values["catalog_enable_trailers"], true),
    catalogPrimarySource,
    catalogStreamProvider,
    playerDefaultLanguage,
    playerDefaultWidth,
    playerAutoplayDefault: asBool(values["player_autoplay_default"], true),
    playerAmbientGlowDefault: asBool(values["player_ambient_glow_default"], true),
    playerCinemaModeAvailable: asBool(values["player_cinema_mode_available"], true),
    playerKeyboardShortcuts: asBool(values["player_keyboard_shortcuts"], true),
    playerSourceSwitcher: asBool(values["player_source_switcher"], true),
    playerMobileGestureBar: asBool(values["player_mobile_gesture_bar"], true),
    playerSkipIntroSec: asNum(values["player_skip_intro_sec"], 85),
    playerAutoNextCountdownSec: asNum(values["player_auto_next_countdown_sec"], 8),
    allowNewSignups: asBool(values["accounts_allow_new_signups"], true),
  };
}

export const DEFAULT_PUBLIC_SITE_CONFIG: PublicSiteConfig =
  buildPublicSiteConfig(getDefaultFeatureValues());
