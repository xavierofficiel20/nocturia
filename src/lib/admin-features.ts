/* ============================================================================
  Catalogue & moteur pur des 300 fonctionnalités du Dashboard Admin Nocturia
  - 12 domaines opérationnels × 25 fonctionnalités distinctes = 300 fonctionnalités
  - Validation serveur/client stricte, presets opérationnels, calculs analytiques,
    percentiles de latence, décodeur Snowflake Discord et export CSV sécurisé.
============================================================================ */

export const OWNER_DISCORD_ID = "1409981197043372164";
export type AdminRole = "user" | "staff" | "founder";
export type AuditSeverity = "info" | "success" | "warning" | "error";

export interface ServerAuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: AdminRole;
  action: string;
  target: string | null;
  details: string;
  severity: AuditSeverity;
}

export type SiteLogCategory =
  | "auth"
  | "ai"
  | "watch"
  | "profile"
  | "settings"
  | "extras"
  | "admin"
  | "security"
  | "system"
  | "error";

export type SiteLogLevel = "info" | "success" | "warning" | "error";

export interface SiteActivityLogEntry {
  id: string;
  createdAt: string;
  category: SiteLogCategory;
  level: SiteLogLevel;
  eventType: string;
  userId: string | null;
  username: string | null;
  path: string | null;
  method: string | null;
  statusCode: number | null;
  details: string;
  metadata: Record<string, unknown>;
}

export const SITE_LOG_CATEGORIES: ReadonlyArray<{ id: SiteLogCategory; label: string }> = [
  { id: "auth", label: "Auth" },
  { id: "ai", label: "IA" },
  { id: "watch", label: "Lecture" },
  { id: "profile", label: "Profils" },
  { id: "settings", label: "Réglages" },
  { id: "extras", label: "Extras" },
  { id: "admin", label: "Admin" },
  { id: "security", label: "Sécurité" },
  { id: "system", label: "Système" },
  { id: "error", label: "Erreurs" },
];

export type AdminDomainId =
  | "overview"
  | "analytics"
  | "catalog"
  | "accounts"
  | "rbac"
  | "moderation"
  | "health"
  | "site"
  | "ai"
  | "player"
  | "community"
  | "audit";

export type AdminFeatureKind = "toggle" | "select" | "number" | "text" | "action";
export type AdminPermissionTier = "staff" | "founder";
export type AdminFeatureValue = boolean | number | string;

export interface AdminFeatureOption {
  value: string;
  label: string;
}

export interface AdminFeature {
  id: string;
  key: string;
  domain: AdminDomainId;
  title: string;
  description: string;
  kind: AdminFeatureKind;
  tier: AdminPermissionTier;
  defaultValue: AdminFeatureValue;
  options?: AdminFeatureOption[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  actionKind?: string;
  tags: string[];
}

export interface AdminDomainMeta {
  id: AdminDomainId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface AdminPreset {
  id: string;
  label: string;
  description: string;
  tier: AdminPermissionTier;
  overrides: Record<string, AdminFeatureValue>;
}

export interface LatencyPercentiles {
  min: number;
  p50: number;
  avg: number;
  p95: number;
  max: number;
  count: number;
}

export interface DecodedSnowflake {
  valid: boolean;
  discordId: string;
  timestampMs: number | null;
  createdAt: string | null;
  ageDays: number | null;
  workerId: number | null;
  processId: number | null;
  increment: number | null;
}

export interface FeatureDiffEntry {
  id: string;
  key: string;
  title: string;
  domain: AdminDomainId;
  defaultValue: AdminFeatureValue;
  currentValue: AdminFeatureValue;
}

export const ADMIN_DOMAINS: readonly AdminDomainMeta[] = [
  {
    id: "overview",
    label: "Vue d'ensemble & KPI",
    shortLabel: "KPI & Pilotage",
    description: "Indicateurs temps réel, rafraîchissement, objectifs et synthèse exécutive.",
  },
  {
    id: "analytics",
    label: "Analytique & Croissance",
    shortLabel: "Analytique",
    description: "Cohortes d'inscriptions, rétention, pics horaires et rapports d'audience.",
  },
  {
    id: "catalog",
    label: "Catalogue & Visionnages",
    shortLabel: "Catalogue",
    description: "Tendances animées, sources vidéo, cache catalogue et métriques de lecture.",
  },
  {
    id: "accounts",
    label: "Comptes & Profils",
    shortLabel: "Comptes",
    description:
      "Recherche multi-critères, filtres membres, multi-profils et exports utilisateurs.",
  },
  {
    id: "rbac",
    label: "Rôles & Permissions",
    shortLabel: "RBAC",
    description: "Matrice Fondateur/Staff/Membre, garde-fous et gouvernance d'accès.",
  },
  {
    id: "moderation",
    label: "Modération & Sécurité",
    shortLabel: "Modération",
    description: "Suspensions, déconnexions forcées, anti-abus, quotas et motifs rapides.",
  },
  {
    id: "health",
    label: "Santé API & Serveur",
    shortLabel: "Infrastructure",
    description: "Sondes externes, base de données, SLA, percentiles P95 et mémoire Node.",
  },
  {
    id: "site",
    label: "Site & Maintenance",
    shortLabel: "Maintenance",
    description: "Verrouillage global, fenêtres planifiées, lecture seule et écran visiteur.",
  },
  {
    id: "ai",
    label: "Assistant IA & Quotas",
    shortLabel: "Moteur IA",
    description: "Modèles NVIDIA/Groq, budget tokens, outils externes et limites de débit.",
  },
  {
    id: "player",
    label: "Lecteur & Expérience",
    shortLabel: "Lecteur",
    description: "Langue par défaut, autoplay, mode cinéma, économie de données et thèmes.",
  },
  {
    id: "community",
    label: "Annonces & Communauté",
    shortLabel: "Communauté",
    description: "Bandeaux d'annonce, serveur Discord, changelog et événements saisonniers.",
  },
  {
    id: "audit",
    label: "Audit, Exports & Outils",
    shortLabel: "Audit & Dev",
    description: "Journal complet, instantanés de configuration, diff et utilitaires techniques.",
  },
] as const;

type FeatureSpec = Omit<AdminFeature, "id" | "domain" | "tags"> & { tags?: string[] };

function buildDomainFeatures(
  domain: AdminDomainId,
  startIndex: number,
  specs: FeatureSpec[],
): AdminFeature[] {
  return specs.map((spec, idx) => ({
    ...spec,
    id: `F${String(startIndex + idx).padStart(3, "0")}`,
    domain,
    tags: spec.tags ?? [domain, spec.kind, spec.tier],
  }));
}

const OVERVIEW_SPECS: FeatureSpec[] = [
  {
    key: "overview_auto_refresh",
    title: "Rafraîchissement automatique KPI",
    description: "Met à jour automatiquement les statistiques et sondes en arrière-plan.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_refresh_interval_sec",
    title: "Intervalle de rafraîchissement",
    description: "Cadence d'actualisation automatique des compteurs en secondes.",
    kind: "number",
    tier: "staff",
    defaultValue: 60,
    min: 15,
    max: 600,
    step: 15,
    unit: "s",
  },
  {
    key: "overview_default_period",
    title: "Période par défaut des KPI",
    description: "Fenêtre temporelle utilisée à l'ouverture du tableau de bord.",
    kind: "select",
    tier: "staff",
    defaultValue: "30d",
    options: [
      { value: "24h", label: "24 heures" },
      { value: "7d", label: "7 jours" },
      { value: "30d", label: "30 jours" },
      { value: "90d", label: "90 jours" },
      { value: "all", label: "Depuis le début" },
    ],
  },
  {
    key: "overview_show_deltas",
    title: "Afficher les variations période",
    description: "Affiche les taux d'évolution et ratios sur chaque carte KPI.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_compact_density",
    title: "Densité compacte des tableaux",
    description: "Réduit les marges verticales pour afficher davantage de lignes à l'écran.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "overview_goal_active_24h",
    title: "Objectif actifs 24 h",
    description: "Seuil quotidien d'utilisateurs actifs pour le suivi d'objectif.",
    kind: "number",
    tier: "staff",
    defaultValue: 100,
    min: 5,
    max: 100000,
    step: 5,
    unit: "membres",
  },
  {
    key: "overview_goal_new_7d",
    title: "Objectif inscriptions 7 jours",
    description: "Objectif hebdomadaire de nouveaux comptes Discord créés.",
    kind: "number",
    tier: "staff",
    defaultValue: 50,
    min: 1,
    max: 50000,
    step: 5,
    unit: "comptes",
  },
  {
    key: "overview_goal_episodes_daily",
    title: "Objectif épisodes suivis",
    description: "Cible globale du volume d'historique de visionnage sur le site.",
    kind: "number",
    tier: "staff",
    defaultValue: 1000,
    min: 10,
    max: 1000000,
    step: 50,
    unit: "épisodes",
  },
  {
    key: "overview_anomaly_alerts",
    title: "Détection d'anomalies KPI",
    description: "Signale les pics de suspensions ou chutes brutales d'activité.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_ban_rate_warn_pct",
    title: "Seuil d'alerte taux de suspension",
    description: "Pourcentage de comptes suspendus au-delà duquel une alerte est affichée.",
    kind: "number",
    tier: "staff",
    defaultValue: 10,
    min: 1,
    max: 50,
    step: 1,
    unit: "%",
  },
  {
    key: "overview_show_recent_signups",
    title: "Bloc dernières inscriptions",
    description: "Affiche les comptes récemment inscrits sur la vue d'ensemble.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_show_recent_audit",
    title: "Flux d'audit sur l'accueil",
    description: "Affiche les dernières opérations d'administration dans la vue principale.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_show_top_anime",
    title: "Classement animés en accueil",
    description: "Affiche le top des animés les plus visionnés dès la vue d'ensemble.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_show_server_card",
    title: "Résumé serveur & runtime",
    description: "Affiche la mémoire Node, l'uptime et la latence DB sur l'accueil.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "overview_recent_limit",
    title: "Nombre d'entrées récentes",
    description: "Quantité de comptes récents affichés dans le tableau de synthèse.",
    kind: "number",
    tier: "staff",
    defaultValue: 8,
    min: 3,
    max: 25,
    step: 1,
    unit: "lignes",
  },
  {
    key: "overview_chart_curve",
    title: "Style de courbe des graphiques",
    description: "Interpolation appliquée aux graphiques temporels du dashboard.",
    kind: "select",
    tier: "staff",
    defaultValue: "monotone",
    options: [
      { value: "monotone", label: "Lissée" },
      { value: "linear", label: "Linéaire" },
      { value: "step", label: "Paliers" },
    ],
  },
  {
    key: "overview_number_format",
    title: "Format d'affichage des nombres",
    description: "Choix entre format intégral exact ou abrégé (k / M).",
    kind: "select",
    tier: "staff",
    defaultValue: "exact",
    options: [
      { value: "exact", label: "Exact (1 240)" },
      { value: "compact", label: "Compact (1,2 k)" },
    ],
  },
  {
    key: "overview_timezone",
    title: "Fuseau horaire d'affichage",
    description: "Fuseau utilisé pour les horodatages et graphiques journaliers.",
    kind: "select",
    tier: "staff",
    defaultValue: "Europe/Paris",
    options: [
      { value: "Europe/Paris", label: "Europe / Paris (CET)" },
      { value: "UTC", label: "UTC universel" },
      { value: "America/Toronto", label: "Amérique / Montréal" },
    ],
  },
  {
    key: "overview_action_refresh_all",
    title: "Actualiser toutes les données",
    description: "Relance immédiatement les statistiques, analytiques, membres et sondes.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "refresh_all",
  },
  {
    key: "overview_action_copy_summary",
    title: "Copier le rapport exécutif",
    description: "Copie un résumé Markdown complet des KPI actuels dans le presse-papiers.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "copy_exec_summary",
  },
  {
    key: "overview_action_export_bundle",
    title: "Exporter le pack diagnostic JSON",
    description: "Télécharge un instantané complet (stats, analytique, santé, audit, config).",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_full_bundle",
  },
  {
    key: "overview_action_open_palette",
    title: "Ouvrir la palette de commandes",
    description: "Lance la recherche globale instantanée (Ctrl+K) sur les 300 fonctions.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_command_palette",
  },
  {
    key: "overview_action_preset_prod",
    title: "Appliquer le preset Production",
    description: "Applique les réglages recommandés pour une exploitation standard.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_production",
  },
  {
    key: "overview_action_goto_analytics",
    title: "Ouvrir l'analytique approfondie",
    description: "Bascule directement vers la section analytique complète du site.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_analytics",
  },
  {
    key: "overview_action_goto_health",
    title: "Ouvrir le moniteur d'infrastructure",
    description: "Bascule vers les sondes API, base de données et mémoire serveur.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_health",
  },
];

const ANALYTICS_SPECS: FeatureSpec[] = [
  {
    key: "analytics_window_days",
    title: "Profondeur historique graphique",
    description: "Nombre de jours agrégés dans les courbes d'inscriptions et d'activité.",
    kind: "select",
    tier: "staff",
    defaultValue: "30",
    options: [
      { value: "7", label: "7 jours" },
      { value: "14", label: "14 jours" },
      { value: "30", label: "30 jours" },
    ],
  },
  {
    key: "analytics_include_staff_in_kpi",
    title: "Inclure le staff dans les métriques",
    description: "Prend en compte les comptes Fondateur et Staff dans les statistiques d'usage.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_exclude_banned_cohorts",
    title: "Exclure les comptes bannis des cohortes",
    description: "Écarte les comptes suspendus lors du calcul de rétention active.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_signups_curve",
    title: "Courbe d'inscriptions journalières",
    description: "Active la série temporelle des nouveaux comptes Discord créés par jour.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_activity_curve",
    title: "Courbe de connexions & activité",
    description: "Active le suivi quotidien des utilisateurs actifs et visionnages.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_retention_7d",
    title: "Calcul rétention 7 jours",
    description: "Calcule la part de membres revenus sur les 7 derniers jours.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_retention_30d",
    title: "Calcul rétention 30 jours",
    description: "Calcule la part de membres actifs sur une fenêtre glissante de 30 jours.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_language_split",
    title: "Répartition VOSTFR / VF",
    description: "Agrège les préférences linguistiques issues des réglages et de l'historique.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_theme_adoption",
    title: "Adoption des thèmes visuels",
    description: "Mesure les thèmes préférés dans les préférences utilisateurs.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_watchlist_funnel",
    title: "Entonnoir des statuts Ma Liste",
    description: "Ventile les animés entre En cours, Terminés, À voir, En pause et Abandonnés.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_favorite_ratio",
    title: "Taux de mise en favoris",
    description: "Calcule la proportion d'entrées de liste marquées comme favorites.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_completion_rate",
    title: "Taux de complétion des animés",
    description: "Mesure la part d'animés terminés par rapport au total des listes.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_track_multi_profile_rate",
    title: "Taux d'adoption multi-profils",
    description: "Suit le nombre moyen de profils créés par compte Discord.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_inactive_threshold_days",
    title: "Seuil d'inactivité compte",
    description: "Nombre de jours sans connexion avant qu'un compte soit classé inactif.",
    kind: "number",
    tier: "staff",
    defaultValue: 30,
    min: 7,
    max: 365,
    step: 1,
    unit: "jours",
  },
  {
    key: "analytics_power_user_episodes",
    title: "Seuil membre très actif",
    description: "Nombre d'épisodes suivis minimum pour classer un membre comme assidu.",
    kind: "number",
    tier: "staff",
    defaultValue: 20,
    min: 5,
    max: 500,
    step: 5,
    unit: "épisodes",
  },
  {
    key: "analytics_top_limit",
    title: "Taille des classements Top",
    description: "Nombre d'animés affichés dans les classements analytiques.",
    kind: "number",
    tier: "staff",
    defaultValue: 10,
    min: 5,
    max: 25,
    step: 1,
    unit: "titres",
  },
  {
    key: "analytics_chart_mode",
    title: "Type de graphique audience",
    description: "Visualisation principale pour la courbe d'inscriptions et d'activité.",
    kind: "select",
    tier: "staff",
    defaultValue: "area",
    options: [
      { value: "area", label: "Aires empilées" },
      { value: "bar", label: "Barres comparatives" },
    ],
  },
  {
    key: "analytics_show_gridlines",
    title: "Quadrillage subtil des graphes",
    description: "Affiche des lignes de repère horizontales fines sur les graphiques.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_show_benchmarks",
    title: "Afficher les repères moyens",
    description: "Ajoute les moyennes par utilisateur sur les cartes analytiques.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "analytics_privacy_mask_ids",
    title: "Masquer les IDs Discord en capture",
    description: "Abrège les identifiants Discord pour les captures d'écran publiques.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "analytics_action_export_json",
    title: "Exporter l'analytique en JSON",
    description: "Télécharge le rapport analytique complet au format JSON structuré.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_analytics_json",
  },
  {
    key: "analytics_action_export_top_csv",
    title: "Exporter le Top Animés en CSV",
    description: "Exporte le classement des animés les plus regardés et favoris en CSV.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_top_anime_csv",
  },
  {
    key: "analytics_action_copy_markdown",
    title: "Copier le bilan hebdomadaire",
    description: "Génère un rapport analytique Markdown prêt pour Discord.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "copy_exec_summary",
  },
  {
    key: "analytics_action_refresh",
    title: "Recalculer les agrégats",
    description: "Interroge à nouveau la base de données pour rafraîchir les séries.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "refresh_analytics",
  },
  {
    key: "analytics_action_filter_inactive",
    title: "Voir les comptes inactifs",
    description: "Ouvre la gestion des comptes filtrée sur les membres inactifs.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_inactive30d",
  },
];

const CATALOG_SPECS: FeatureSpec[] = [
  {
    key: "catalog_primary_source",
    title: "Source catalogue principale",
    description: "Fournisseur prioritaire pour les métadonnées et tendances animées.",
    kind: "select",
    tier: "founder",
    defaultValue: "anilist",
    options: [
      { value: "anilist", label: "AniList GraphQL" },
      { value: "jikan", label: "Jikan / MyAnimeList" },
      { value: "hybrid", label: "Hybride AniList + HeiwaStream" },
    ],
  },
  {
    key: "catalog_stream_provider",
    title: "Fournisseur de flux vidéo",
    description: "Source principale de lecture des épisodes pour le catalogue.",
    kind: "select",
    tier: "founder",
    defaultValue: "heiwastream",
    options: [
      { value: "heiwastream", label: "HeiwaStream" },
      { value: "auto_fallback", label: "Auto avec secours" },
    ],
  },
  {
    key: "catalog_enable_vf",
    title: "Activer les versions VF",
    description: "Autorise la découverte et la lecture des épisodes doublés en français.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_vostfr",
    title: "Activer les versions VOSTFR",
    description: "Autorise la lecture des épisodes en version originale sous-titrée.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_seasonal",
    title: "Section Saisons en cours",
    description: "Affiche le planning et les sorties animées de la saison active.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_trending",
    title: "Carrousel Tendances",
    description: "Met en avant les animés les plus populaires sur la page d'accueil.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_movies",
    title: "Inclure les films d'animation",
    description: "Affiche les longs-métrages animés dans les résultats du catalogue.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_ova",
    title: "Inclure les OAV & Spéciaux",
    description: "Inclut les épisodes spéciaux et OAV dans la navigation.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_adult_filter_strict",
    title: "Filtre contenu sensible strict",
    description: "Exclut strictement les titres adultes des résultats de recherche.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_cache_ttl_min",
    title: "Durée de cache catalogue",
    description: "Durée de mise en cache des réponses métadonnées côté serveur.",
    kind: "number",
    tier: "founder",
    defaultValue: 15,
    min: 1,
    max: 240,
    step: 1,
    unit: "min",
  },
  {
    key: "catalog_search_min_chars",
    title: "Caractères min. recherche",
    description: "Nombre minimal de lettres avant de déclencher une requête catalogue.",
    kind: "number",
    tier: "founder",
    defaultValue: 2,
    min: 1,
    max: 5,
    step: 1,
    unit: "car.",
  },
  {
    key: "catalog_page_size",
    title: "Titres par page catalogue",
    description: "Nombre d'animés chargés par lot sur la page catalogue.",
    kind: "number",
    tier: "founder",
    defaultValue: 24,
    min: 12,
    max: 60,
    step: 6,
    unit: "titres",
  },
  {
    key: "catalog_show_anilist_scores",
    title: "Afficher les notes AniList",
    description: "Affiche le score communautaire sur les cartes et fiches animés.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "catalog_show_episode_count",
    title: "Afficher le nombre d'épisodes",
    description: "Indique le total d'épisodes connus sur chaque fiche.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "catalog_show_studio_meta",
    title: "Afficher le studio d'animation",
    description: "Affiche le studio de production dans les fiches détaillées.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "catalog_enable_games_page",
    title: "Activer l'espace Mini-jeux",
    description: "Rend accessible la section quiz et jeux animés du site.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_intel_panel",
    title: "Panneau d'analyse fiche animé",
    description: "Affiche les statistiques détaillées et recommandations sur chaque animé.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_enable_trailers",
    title: "Bandes-annonces intégrées",
    description: "Autorise la lecture des trailers YouTube sur les fiches animés.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_prefetch_next_ep",
    title: "Préchargement épisode suivant",
    description: "Prépare les métadonnées de l'épisode suivant en fin de lecture.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_sync_watchlist_auto",
    title: "Sync automatique Ma Liste",
    description: "Passe automatiquement un animé en 'En cours' au lancement d'un épisode.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "catalog_history_retention_limit",
    title: "Limite d'historique par profil",
    description: "Nombre maximal d'épisodes conservés dans l'historique d'un profil.",
    kind: "number",
    tier: "founder",
    defaultValue: 200,
    min: 50,
    max: 1000,
    step: 50,
    unit: "entrées",
  },
  {
    key: "catalog_watchlist_max_items",
    title: "Limite Ma Liste par profil",
    description: "Capacité maximale d'animés enregistrés par profil utilisateur.",
    kind: "number",
    tier: "founder",
    defaultValue: 500,
    min: 50,
    max: 2000,
    step: 50,
    unit: "animés",
  },
  {
    key: "catalog_action_probe_anilist",
    title: "Tester l'API AniList",
    description: "Exécute une sonde temps réel vers GraphQL AniList.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "probe_anilist",
  },
  {
    key: "catalog_action_probe_heiwastream",
    title: "Tester la source HeiwaStream",
    description: "Vérifie la disponibilité et la latence du serveur vidéo.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "probe_heiwastream",
  },
  {
    key: "catalog_action_probe_jikan",
    title: "Tester l'API Jikan / MAL",
    description: "Contrôle le temps de réponse de la source secondaire Jikan.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "probe_jikan",
  },
];

const ACCOUNTS_SPECS: FeatureSpec[] = [
  {
    key: "accounts_allow_new_signups",
    title: "Autoriser les nouvelles inscriptions",
    description: "Permet à de nouveaux comptes Discord de s'inscrire sur Nocturia.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "accounts_max_profiles_per_user",
    title: "Profils maximum par compte",
    description: "Nombre limite de profils que chaque utilisateur peut créer.",
    kind: "number",
    tier: "founder",
    defaultValue: 5,
    min: 1,
    max: 10,
    step: 1,
    unit: "profils",
  },
  {
    key: "accounts_allow_custom_avatars",
    title: "Avatars personnalisés",
    description: "Autorise les profils à choisir des avatars hors Discord.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "accounts_allow_profile_banners",
    title: "Bannières de profil",
    description: "Active la personnalisation de bannière sur la page profil.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "accounts_allow_cloud_sync",
    title: "Synchronisation cloud des profils",
    description: "Active la sauvegarde cloud de l'historique et des listes.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "accounts_min_discord_age_days",
    title: "Âge minimal compte Discord",
    description: "Âge minimum recommandé d'un compte Discord (0 = aucune restriction).",
    kind: "number",
    tier: "founder",
    defaultValue: 0,
    min: 0,
    max: 365,
    step: 1,
    unit: "jours",
  },
  {
    key: "accounts_session_ttl_days",
    title: "Durée de session utilisateur",
    description: "Durée de validité cible des cookies de session signés.",
    kind: "number",
    tier: "founder",
    defaultValue: 30,
    min: 1,
    max: 90,
    step: 1,
    unit: "jours",
  },
  {
    key: "accounts_default_sort",
    title: "Tri par défaut des membres",
    description: "Ordre initial de la table des comptes dans l'onglet Utilisateurs.",
    kind: "select",
    tier: "staff",
    defaultValue: "lastLoginAt",
    options: [
      { value: "lastLoginAt", label: "Dernière activité" },
      { value: "createdAt", label: "Date d'inscription" },
      { value: "username", label: "Nom alphabétique" },
      { value: "historyCount", label: "Épisodes visionnés" },
      { value: "listCount", label: "Taille Ma Liste" },
    ],
  },
  {
    key: "accounts_page_size",
    title: "Comptes affichés par page",
    description: "Pagination de la grille de gestion des membres.",
    kind: "select",
    tier: "staff",
    defaultValue: "25",
    options: [
      { value: "15", label: "15 lignes" },
      { value: "25", label: "25 lignes" },
      { value: "50", label: "50 lignes" },
      { value: "100", label: "100 lignes" },
    ],
  },
  {
    key: "accounts_show_discord_id",
    title: "Afficher l'ID Discord en table",
    description: "Affiche l'identifiant numérique Snowflake sous chaque pseudo.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_show_last_watched",
    title: "Colonne dernier animé visionné",
    description: "Affiche le dernier épisode vu directement dans le tableau membres.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_show_profile_count",
    title: "Colonne nombre de profils",
    description: "Affiche le compteur de profils actifs pour chaque compte.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_highlight_new_7d",
    title: "Repérer les nouveaux inscrits",
    description: "Signale visuellement les comptes créés au cours des 7 derniers jours.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_highlight_inactive",
    title: "Repérer les comptes dormants",
    description: "Signale les comptes sans connexion au-delà du seuil d'inactivité.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "accounts_enable_bulk_selection",
    title: "Sélection multiple par lot",
    description: "Active les cases à cocher pour modérer plusieurs comptes simultanément.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_bulk_max_batch",
    title: "Taille maximale d'un lot",
    description: "Plafond de comptes modifiables en une seule action groupée.",
    kind: "number",
    tier: "founder",
    defaultValue: 25,
    min: 5,
    max: 50,
    step: 5,
    unit: "comptes",
  },
  {
    key: "accounts_require_ban_reason",
    title: "Motif obligatoire sur suspension",
    description: "Exige la saisie d'un motif clair avant de suspendre un membre.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "accounts_show_snowflake_age",
    title: "Afficher l'âge du compte Discord",
    description: "Calcule et affiche la date de création Discord dans la fiche membre.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "accounts_action_export_csv",
    title: "Exporter les comptes en CSV",
    description: "Télécharge la liste des membres filtrés au format CSV sécurisé.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_users_csv",
  },
  {
    key: "accounts_action_export_json",
    title: "Exporter les comptes en JSON",
    description: "Télécharge la liste complète des comptes et compteurs au format JSON.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_users_json",
  },
  {
    key: "accounts_action_filter_banned",
    title: "Filtrer les comptes suspendus",
    description: "Ouvre la table utilisateurs filtrée sur les comptes actuellement bannis.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_banned",
  },
  {
    key: "accounts_action_filter_active24h",
    title: "Filtrer les actifs (24 h)",
    description: "Affiche uniquement les membres connectés au cours des dernières 24 heures.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_active24h",
  },
  {
    key: "accounts_action_filter_staff",
    title: "Filtrer l'équipe Staff & Fondateur",
    description: "Isole les comptes disposant de privilèges d'administration.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_staff",
  },
  {
    key: "accounts_action_decode_snowflake",
    title: "Ouvrir le décodeur Snowflake Discord",
    description: "Ouvre l'utilitaire de décodage d'identifiant Discord dans Audit & Outils.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_snowflake_tool",
  },
  {
    key: "accounts_action_goto_users",
    title: "Ouvrir l'annuaire des membres",
    description: "Accède immédiatement à la grille complète de gestion des comptes.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_users",
  },
];

const RBAC_SPECS: FeatureSpec[] = [
  {
    key: "rbac_owner_shield",
    title: "Bouclier compte Propriétaire",
    description: "Verrouille toute modification ou suspension visant le propriétaire principal.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_self_action_lock",
    title: "Protection contre l'auto-modération",
    description: "Empêche un administrateur de rétrograder ou suspendre son propre compte.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_founder_only_site_lock",
    title: "Verrouillage site réservé Fondateur",
    description: "Limite l'activation du mode maintenance global aux comptes Fondateur.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_founder_only_roles",
    title: "Gestion des rôles réservée Fondateur",
    description: "Seuls les Fondateurs peuvent attribuer ou retirer des rôles Staff.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_owner_only_founder_promo",
    title: "Promotion Fondateur réservée Propriétaire",
    description: "Restreint la nomination d'un nouveau Fondateur au propriétaire initial.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_ban_members",
    title: "Staff autorisé à suspendre les membres",
    description: "Permet aux modérateurs Staff de suspendre les comptes de rôle Membre.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_kick_members",
    title: "Staff autorisé à déconnecter les membres",
    description: "Permet aux modérateurs Staff de révoquer les sessions actives des membres.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_unban_members",
    title: "Staff autorisé à réactiver les membres",
    description: "Permet au Staff de lever une suspension sur un compte Membre.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_view_history",
    title: "Staff autorisé à consulter l'historique",
    description: "Donne accès au tiroir d'historique et de listes dans l'inspecteur membre.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_export_csv",
    title: "Staff autorisé aux exports CSV",
    description: "Permet au Staff de télécharger les exports de tableaux filtrés.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_run_probes",
    title: "Staff autorisé aux sondes API",
    description: "Autorise le Staff à lancer manuellement les diagnostics de latence.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_view_audit",
    title: "Staff autorisé au journal d'audit",
    description: "Rend le journal d'activité lisible par les comptes Staff.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_staff_can_bulk_moderate",
    title: "Actions groupées autorisées au Staff",
    description: "Autorise le Staff à utiliser la modération par lot sur les membres.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "rbac_confirm_role_promotion",
    title: "Double confirmation changement de rôle",
    description: "Exige une modale de confirmation avant toute élévation de privilèges.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_log_all_role_changes",
    title: "Traçabilité stricte des rôles",
    description: "Enregistre chaque promotion ou rétrogradation en priorité élevée dans l'audit.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_max_founders_alert",
    title: "Seuil d'alerte nombre de Fondateurs",
    description: "Alerte si le nombre de comptes Fondateur dépasse cette limite.",
    kind: "number",
    tier: "founder",
    defaultValue: 3,
    min: 1,
    max: 15,
    step: 1,
    unit: "comptes",
  },
  {
    key: "rbac_max_staff_alert",
    title: "Seuil d'alerte effectif Staff",
    description: "Alerte de gouvernance si l'équipe Staff dépasse ce plafond.",
    kind: "number",
    tier: "founder",
    defaultValue: 15,
    min: 1,
    max: 100,
    step: 1,
    unit: "comptes",
  },
  {
    key: "rbac_session_recheck_min",
    title: "Vérification session admin",
    description: "Fréquence de revalidation côté serveur des droits de session.",
    kind: "number",
    tier: "founder",
    defaultValue: 5,
    min: 1,
    max: 60,
    step: 1,
    unit: "min",
  },
  {
    key: "rbac_deny_banned_staff",
    title: "Révocation immédiate si suspendu",
    description: "Coupe instantanément l'accès admin si un compte Staff est suspendu.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_read_only_audit_mode",
    title: "Mode lecture seule Staff",
    description: "Restreint temporairement tout le Staff à la consultation uniquement.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "rbac_strict_origin_check",
    title: "Contrôle d'origine strict API admin",
    description: "Exige la cohérence des en-têtes d'origine sur les mutations sensibles.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "rbac_badge_visibility",
    title: "Style des badges de rôle",
    description: "Présentation des rôles dans le panneau d'administration.",
    kind: "select",
    tier: "staff",
    defaultValue: "minimal",
    options: [
      { value: "minimal", label: "Texte sobre" },
      { value: "accent", label: "Accent coloré" },
    ],
  },
  {
    key: "rbac_action_view_staff_list",
    title: "Inspecter l'équipe d'administration",
    description: "Filtre immédiatement la liste des utilisateurs sur Staff et Fondateurs.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_staff",
  },
  {
    key: "rbac_action_preset_high_security",
    title: "Activer le profil Haute Sécurité",
    description: "Durcit les permissions, limites de débit et contrôles d'accès.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_high_security",
  },
  {
    key: "rbac_action_export_policy",
    title: "Exporter la matrice RBAC (JSON)",
    description: "Télécharge l'instantané actuel de toutes les règles d'accès.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_config_json",
  },
];

const MODERATION_SPECS: FeatureSpec[] = [
  {
    key: "mod_default_ban_reason",
    title: "Motif de suspension par défaut",
    description: "Texte pré-rempli lorsqu'aucun motif personnalisé n'est saisi.",
    kind: "text",
    tier: "founder",
    defaultValue: "Non-respect des règles de la communauté Nocturia",
  },
  {
    key: "mod_default_kick_reason",
    title: "Motif de déconnexion par défaut",
    description: "Raison consignée lors d'une révocation de session rapide.",
    kind: "text",
    tier: "founder",
    defaultValue: "Vérification de session demandée par l'équipe",
  },
  {
    key: "mod_kick_on_ban",
    title: "Révoquer la session lors d'un ban",
    description: "Force immédiatement la déconnexion du membre suspendu.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_show_ban_reason_to_user",
    title: "Afficher le motif au membre banni",
    description: "Affiche la raison de suspension sur l'écran de blocage du compte.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_allow_discord_appeal_link",
    title: "Lien de recours Discord sur écran ban",
    description: "Affiche le bouton vers le serveur Discord pour contester une sanction.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_rate_limit_api_per_min",
    title: "Limite requêtes API / minute",
    description: "Plafond global de requêtes par client avant limitation de débit.",
    kind: "number",
    tier: "founder",
    defaultValue: 120,
    min: 20,
    max: 600,
    step: 10,
    unit: "req/min",
  },
  {
    key: "mod_rate_limit_auth_per_min",
    title: "Limite tentatives connexion / min",
    description: "Protection anti-rafale sur les endpoints d'authentification.",
    kind: "number",
    tier: "founder",
    defaultValue: 15,
    min: 3,
    max: 60,
    step: 1,
    unit: "req/min",
  },
  {
    key: "mod_flag_rapid_signups",
    title: "Alerte vague d'inscriptions",
    description: "Signale une hausse anormale de créations de comptes en 24 h.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "mod_rapid_signup_threshold",
    title: "Seuil vague d'inscriptions (24 h)",
    description: "Nombre d'inscriptions en 24 h déclenchant une alerte modération.",
    kind: "number",
    tier: "founder",
    defaultValue: 50,
    min: 5,
    max: 1000,
    step: 5,
    unit: "comptes",
  },
  {
    key: "mod_flag_empty_profiles",
    title: "Repérer les comptes sans activité",
    description: "Met en évidence les comptes sans aucun épisode ni liste enregistrée.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "mod_sanitize_usernames",
    title: "Assainissement strict des pseudos",
    description: "Filtre les caractères de contrôle et longues chaînes dans les pseudos.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_block_disposable_links",
    title: "Bloquer liens externes non fiables",
    description: "Restreint les URLs externes dans les annonces et profils.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_cooldown_after_kick_sec",
    title: "Délai de grâce après kick",
    description: "Temps minimal recommandé avant reconnexion après expulsion.",
    kind: "number",
    tier: "founder",
    defaultValue: 30,
    min: 0,
    max: 600,
    step: 10,
    unit: "s",
  },
  {
    key: "mod_audit_every_inspection",
    title: "Journaliser l'inspection de compte",
    description: "Enregistre dans l'audit chaque ouverture de fiche membre détaillée.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "mod_require_confirm_unban",
    title: "Confirmation avant réactivation",
    description: "Demande une validation avant de lever la suspension d'un compte.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "mod_escalation_level",
    title: "Niveau de vigilance modération",
    description: "Règle la sensibilité des alertes de sécurité sur le panel.",
    kind: "select",
    tier: "founder",
    defaultValue: "normal",
    options: [
      { value: "relaxed", label: "Souple" },
      { value: "normal", label: "Standard" },
      { value: "strict", label: "Renforcé" },
      { value: "lockdown", label: "Vigilance maximale" },
    ],
  },
  {
    key: "mod_auto_tag_suspicious",
    title: "Marquage comptes récents Discord",
    description: "Signale les comptes Discord créés depuis moins de 7 jours.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "mod_csv_formula_protection",
    title: "Protection injection CSV",
    description: "Neutralise automatiquement les préfixes de formules dans les exports CSV.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_mask_error_stack",
    title: "Masquer les traces serveur",
    description: "Garantit qu'aucune trace interne n'est exposée dans les réponses HTTP.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_headers_no_store",
    title: "En-têtes Cache-Control no-store",
    description: "Interdit la mise en cache navigateur des réponses administratives.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "mod_template_spam",
    title: "Modèle motif : Spam / abus",
    description: "Texte rapide utilisé pour les suspensions liées au spam.",
    kind: "text",
    tier: "staff",
    defaultValue: "Spam répété ou abus des services du site",
  },
  {
    key: "mod_template_tos",
    title: "Modèle motif : Règlement",
    description: "Texte rapide utilisé pour les infractions au règlement.",
    kind: "text",
    tier: "staff",
    defaultValue: "Infraction aux conditions d'utilisation Nocturia",
  },
  {
    key: "mod_action_view_banned",
    title: "Consulter les comptes suspendus",
    description: "Affiche la liste filtrée des comptes actuellement bannis.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "filter_banned",
  },
  {
    key: "mod_action_preset_strict",
    title: "Activer le preset Modération Stricte",
    description: "Active le motif obligatoire, le contrôle renforcé et l'audit détaillé.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_strict_moderation",
  },
  {
    key: "mod_action_export_audit",
    title: "Exporter le journal de modération",
    description: "Télécharge l'historique des actions d'administration au format CSV.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_audit_csv",
  },
];

const HEALTH_SPECS: FeatureSpec[] = [
  {
    key: "health_probe_timeout_ms",
    title: "Timeout des sondes HTTP",
    description: "Délai maximal d'attente avant de considérer un service hors ligne.",
    kind: "number",
    tier: "founder",
    defaultValue: 6500,
    min: 1000,
    max: 15000,
    step: 500,
    unit: "ms",
  },
  {
    key: "health_slow_threshold_ms",
    title: "Seuil de latence lente",
    description: "Temps de réponse (ms) au-delà duquel un service passe en état 'Lent'.",
    kind: "number",
    tier: "staff",
    defaultValue: 1200,
    min: 200,
    max: 5000,
    step: 100,
    unit: "ms",
  },
  {
    key: "health_db_slow_threshold_ms",
    title: "Seuil de latence Base de données",
    description: "Latence maximale normale pour une requête de santé Supabase.",
    kind: "number",
    tier: "staff",
    defaultValue: 600,
    min: 100,
    max: 3000,
    step: 50,
    unit: "ms",
  },
  {
    key: "health_sla_target_pct",
    title: "Objectif SLA disponibilité",
    description: "Taux de disponibilité cible pour les services critiques du site.",
    kind: "number",
    tier: "staff",
    defaultValue: 99.5,
    min: 90,
    max: 100,
    step: 0.1,
    unit: "%",
  },
  {
    key: "health_memory_warn_mb",
    title: "Seuil d'alerte mémoire Node",
    description: "Consommation RAM RSS (Mo) au-delà de laquelle une alerte est affichée.",
    kind: "number",
    tier: "staff",
    defaultValue: 512,
    min: 128,
    max: 4096,
    step: 64,
    unit: "Mo",
  },
  {
    key: "health_history_window",
    title: "Profondeur historique sparklines",
    description: "Nombre d'échantillons de latence conservés en mémoire par service.",
    kind: "number",
    tier: "founder",
    defaultValue: 40,
    min: 10,
    max: 100,
    step: 5,
    unit: "points",
  },
  {
    key: "health_probe_anilist_enabled",
    title: "Surveiller AniList GraphQL",
    description: "Inclut l'API AniList dans les cycles de vérification de santé.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_probe_discord_enabled",
    title: "Surveiller l'API Discord",
    description: "Inclut la passerelle Discord OAuth2 dans les sondes de santé.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_probe_heiwastream_enabled",
    title: "Surveiller HeiwaStream",
    description: "Inclut la source vidéo HeiwaStream dans les sondes de santé.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_probe_jikan_enabled",
    title: "Surveiller Jikan (MyAnimeList)",
    description: "Inclut l'API publique Jikan dans la supervision externe.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_probe_kitsu_enabled",
    title: "Surveiller l'API Kitsu",
    description: "Inclut le service secondaire Kitsu dans les sondes.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_probe_db_enabled",
    title: "Surveiller la Base de données",
    description: "Mesure la connectivité et la latence de la base Supabase.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_show_percentiles",
    title: "Afficher les percentiles P50 / P95",
    description: "Affiche les statistiques détaillées de distribution des latences.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_show_heap_details",
    title: "Détails mémoire Heap V8",
    description: "Affiche Heap Used, Heap Total et RSS du processus Node.js.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_show_http_codes",
    title: "Afficher les codes statut HTTP",
    description: "Indique le code HTTP exact retourné par chaque service sondé.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_auto_probe_on_open",
    title: "Sonde automatique à l'ouverture",
    description: "Déclenche un diagnostic complet dès l'entrée dans l'onglet Santé.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_alert_on_outage",
    title: "Notification visuelle de panne",
    description: "Affiche un bandeau d'alerte si un service critique ne répond plus.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "health_sparkline_style",
    title: "Style des sparklines latence",
    description: "Rendu visuel des mini-courbes de temps de réponse.",
    kind: "select",
    tier: "staff",
    defaultValue: "area",
    options: [
      { value: "area", label: "Courbe remplie" },
      { value: "line", label: "Ligne fine" },
    ],
  },
  {
    key: "health_action_run_all",
    title: "Lancer toutes les sondes maintenant",
    description: "Exécute un test simultané de toutes les API externes et de la DB.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "run_health",
  },
  {
    key: "health_action_probe_discord",
    title: "Sonder l'API Discord",
    description: "Teste uniquement la disponibilité de Discord OAuth2.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "probe_discord",
  },
  {
    key: "health_action_probe_db",
    title: "Sonder la Base de données",
    description: "Mesure immédiatement un aller-retour SQL sur Supabase.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "probe_db",
  },
  {
    key: "health_action_reset_history",
    title: "Réinitialiser l'historique des sondes",
    description: "Efface les séries de latence en mémoire pour repartir sur un cycle propre.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "reset_health_history",
  },
  {
    key: "health_action_export_diag",
    title: "Exporter le diagnostic infrastructure",
    description: "Télécharge le rapport complet de latence et mémoire serveur en JSON.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_full_bundle",
  },
  {
    key: "health_action_preset_eco",
    title: "Activer le preset Éco-ressources",
    description: "Allonge les intervalles de rafraîchissement pour économiser les quotas.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_eco",
  },
  {
    key: "health_action_goto_health",
    title: "Afficher la console Infrastructure",
    description: "Ouvre la page dédiée aux sondes temps réel et à la télémétrie serveur.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_health",
  },
];

const SITE_SPECS: FeatureSpec[] = [
  {
    key: "site_maintenance_scheduled",
    title: "Maintenance planifiée annoncée",
    description: "Signale une fenêtre de maintenance à venir dans le panneau de contrôle.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "site_maintenance_eta_min",
    title: "Durée estimée de maintenance",
    description: "Estimation en minutes affichée pour informer les visiteurs.",
    kind: "number",
    tier: "founder",
    defaultValue: 30,
    min: 5,
    max: 720,
    step: 5,
    unit: "min",
  },
  {
    key: "site_read_only_mode",
    title: "Mode lecture seule global",
    description: "Gèle temporairement les écritures non critiques pendant une opération.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "site_founder_bypass_notice",
    title: "Bandeau rappel Fondateur actif",
    description: "Affiche un bandeau discret aux Fondateurs quand le site est verrouillé.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_lock_show_discord",
    title: "Bouton Discord sur écran verrouillé",
    description: "Permet aux visiteurs de rejoindre le Discord pendant une maintenance.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_lock_show_founder_login",
    title: "Lien Accès Fondateur sur écran bloqué",
    description: "Conserve un accès rapide à la connexion Discord depuis l'écran de maintenance.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_default_reason_type",
    title: "Motif de verrouillage par défaut",
    description: "Catégorie sélectionnée par défaut lors de la mise en maintenance.",
    kind: "select",
    tier: "founder",
    defaultValue: "maintenance",
    options: [
      { value: "maintenance", label: "Maintenance" },
      { value: "technical_issue", label: "Problème technique" },
      { value: "update", label: "Mise à jour" },
      { value: "security", label: "Sécurité" },
      { value: "custom", label: "Information" },
    ],
  },
  {
    key: "site_template_maint_title",
    title: "Modèle titre : Maintenance",
    description: "Titre rapide pour une opération planifiée.",
    kind: "text",
    tier: "founder",
    defaultValue: "Maintenance planifiée en cours",
  },
  {
    key: "site_template_update_title",
    title: "Modèle titre : Mise à jour",
    description: "Titre rapide lors du déploiement d'une nouvelle version.",
    kind: "text",
    tier: "founder",
    defaultValue: "Déploiement d'une mise à jour Nocturia",
  },
  {
    key: "site_template_incident_title",
    title: "Modèle titre : Incident",
    description: "Titre rapide en cas d'incident technique sur un fournisseur.",
    kind: "text",
    tier: "founder",
    defaultValue: "Incident technique temporaire",
  },
  {
    key: "site_template_security_title",
    title: "Modèle titre : Sécurité",
    description: "Titre rapide pour un verrouillage préventif de sécurité.",
    kind: "text",
    tier: "founder",
    defaultValue: "Vérification de sécurité en cours",
  },
  {
    key: "site_enable_pwa_install",
    title: "Installation application web (PWA)",
    description: "Autorise les utilisateurs à installer Nocturia sur leur appareil.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_seo_indexing",
    title: "Indexation moteurs de recherche",
    description: "Autorise l'indexation publique des pages catalogue et accueil.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_cinema_intro",
    title: "Animation d'entrée cinéma",
    description: "Active la transition d'ouverture visuelle au premier chargement.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_ambient_music",
    title: "Ambiance sonore optionnelle",
    description: "Rend disponible le lecteur de musique d'ambiance dans le site.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_global_shortcuts",
    title: "Raccourcis clavier globaux",
    description: "Active la navigation clavier rapide sur les pages publiques.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_info_banner",
    title: "Bandeau d'information projet",
    description: "Affiche le message d'information indépendant aux nouveaux visiteurs.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "site_enable_christmas_snow",
    title: "Effet saisonnier neige",
    description: "Active les particules hivernales sur l'interface publique.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "site_contact_discord_url",
    title: "Lien d'invitation Discord officiel",
    description: "URL utilisée sur l'écran de maintenance et de suspension.",
    kind: "text",
    tier: "founder",
    defaultValue: "https://discord.gg/B2umQkPBFS",
  },
  {
    key: "site_status_page_message",
    title: "Note interne d'exploitation",
    description: "Mémo partagé entre Fondateurs et Staff sur l'état de la plateforme.",
    kind: "text",
    tier: "staff",
    defaultValue: "Tous les systèmes sont opérationnels.",
  },
  {
    key: "site_action_lock_now",
    title: "Verrouiller le site immédiatement",
    description: "Active le verrouillage visiteur sur /api/admin/site-status.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "lock_site",
  },
  {
    key: "site_action_unlock_now",
    title: "Rouvrir le site au public",
    description: "Désactive immédiatement l'écran de maintenance.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "unlock_site",
  },
  {
    key: "site_action_preset_maintenance",
    title: "Préparer un mode Maintenance",
    description: "Configure les options de lecture seule et durée estimée avant bascule.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_maintenance",
  },
  {
    key: "site_action_goto_site",
    title: "Ouvrir le studio Maintenance",
    description: "Accède à l'éditeur d'écran de verrouillage avec aperçu en direct.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_site",
  },
  {
    key: "site_action_open_public",
    title: "Ouvrir la page d'accueil publique",
    description: "Bascule vers le site visiteur Nocturia.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_home",
  },
];

const AI_SPECS: FeatureSpec[] = [
  {
    key: "ai_enabled_global",
    title: "Activer l'Assistant IA Nocturia",
    description: "Active ou met en pause la page /ia et le compagnon IA.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_companion_widget_enabled",
    title: "Widget Compagnon IA flottant",
    description: "Affiche l'accès rapide à l'assistant sur les pages catalogue et accueil.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_primary_provider",
    title: "Fournisseur IA principal",
    description: "Passerelle utilisée par défaut pour l'inférence conversationnelle.",
    kind: "select",
    tier: "founder",
    defaultValue: "nvidia",
    options: [
      { value: "nvidia", label: "NVIDIA Build (40 req/min)" },
      { value: "groq", label: "Groq Cloud" },
      { value: "auto", label: "Sélection automatique" },
    ],
  },
  {
    key: "ai_default_model_tier",
    title: "Profil de modèle par défaut",
    description: "Arbitrage vitesse vs profondeur de raisonnement à l'ouverture du chat.",
    kind: "select",
    tier: "founder",
    defaultValue: "fast",
    options: [
      { value: "fast", label: "Rapide (latence minimale)" },
      { value: "balanced", label: "Équilibré" },
      { value: "reasoning", label: "Raisonnement avancé" },
    ],
  },
  {
    key: "ai_rate_limit_rpm",
    title: "Quota appels IA par minute",
    description: "Plafond de requêtes IA aligné sur le quota fournisseur (40/min NVIDIA).",
    kind: "number",
    tier: "founder",
    defaultValue: 40,
    min: 5,
    max: 120,
    step: 5,
    unit: "req/min",
  },
  {
    key: "ai_cooldown_ms",
    title: "Cooldown entre messages IA",
    description: "Délai minimal entre deux messages (0 ms sur NVIDIA Build).",
    kind: "number",
    tier: "founder",
    defaultValue: 0,
    min: 0,
    max: 15000,
    step: 500,
    unit: "ms",
  },
  {
    key: "ai_max_tokens_per_reply",
    title: "Budget tokens max par réponse",
    description: "Longueur maximale autorisée par génération de l'assistant (0 = illimité).",
    kind: "number",
    tier: "founder",
    defaultValue: 0,
    min: 0,
    max: 32768,
    step: 512,
    unit: "tokens",
  },
  {
    key: "ai_enable_markdown_colors",
    title: "Markdown riche & textes colorés",
    description: "Autorise la mise en forme Markdown complète et les couleurs dans les réponses.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_enable_reasoning_accordion",
    title: "Accordéon de raisonnement (ChatReasoning)",
    description: "Affiche les étapes de réflexion et d'outils dans l'accordéon dédié.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_enable_site_tools",
    title: "Outils internes catalogue Nocturia",
    description: "Autorise l'IA à chercher des animés, tendances et saisons du site.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_enable_web_external_tools",
    title: "Outils externes (météo, wiki, maths, etc.)",
    description: "Active les 27+ outils externes disponibles pour les assistants.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_enable_account_context",
    title: "Contexte compte & Ma Liste",
    description: "Permet des recommandations personnalisées selon l'historique du membre.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_enable_proactive_insights",
    title: "Insights proactifs sur fiches animés",
    description: "Génère des analyses courtes sur les fiches détaillées d'animés.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_require_auth_for_chat",
    title: "Connexion Discord requise pour l'IA",
    description: "Limite l'accès à l'assistant IA aux membres authentifiés uniquement.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "ai_max_tools_per_turn",
    title: "Nombre max d'appels d'outils / tour",
    description: "Limite la profondeur d'enchaînement d'outils sur une même question.",
    kind: "number",
    tier: "founder",
    defaultValue: 6,
    min: 1,
    max: 12,
    step: 1,
    unit: "outils",
  },
  {
    key: "ai_streaming_enabled",
    title: "Réponses en streaming temps réel",
    description: "Affiche les tokens générés au fil de l'eau pour réduire la latence perçue.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_safe_html_strip",
    title: "Filtrage HTML strict dans les réponses",
    description: "Garantit un rendu sûr sans injection HTML brute dans le chat IA.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_fallback_on_error",
    title: "Bascule automatique si erreur modèle",
    description: "Passe automatiquement sur un modèle de secours en cas de timeout.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "ai_show_model_latency",
    title: "Afficher le temps de réponse IA",
    description: "Indique la durée de génération dans l'interface de monitoring IA.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "ai_max_history_messages",
    title: "Mémoire conversationnelle max",
    description: "Nombre de messages précédents transmis au modèle à chaque tour.",
    kind: "number",
    tier: "founder",
    defaultValue: 20,
    min: 4,
    max: 50,
    step: 2,
    unit: "messages",
  },
  {
    key: "ai_language_default",
    title: "Langue système de l'assistant",
    description: "Langue prioritaire imposée dans le prompt système de l'IA.",
    kind: "select",
    tier: "founder",
    defaultValue: "fr",
    options: [
      { value: "fr", label: "Français" },
      { value: "en", label: "Anglais" },
      { value: "auto", label: "Langue de l'utilisateur" },
    ],
  },
  {
    key: "ai_tool_timeout_ms",
    title: "Timeout exécution d'outil externe",
    description: "Temps maximal accordé à un outil externe (Wikipedia, météo, crypto…).",
    kind: "number",
    tier: "founder",
    defaultValue: 8000,
    min: 2000,
    max: 20000,
    step: 1000,
    unit: "ms",
  },
  {
    key: "ai_action_check_status",
    title: "Vérifier l'état du moteur IA",
    description: "Actualise le statut des fournisseurs NVIDIA/Groq et le nombre d'outils.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "refresh_analytics",
  },
  {
    key: "ai_action_open_ia",
    title: "Ouvrir l'interface IA (/ia)",
    description: "Accède directement à la page de conversation IA pour tester.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_ia",
  },
  {
    key: "ai_action_export_ai_config",
    title: "Exporter les paramètres IA",
    description: "Télécharge la configuration complète de l'assistant au format JSON.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_config_json",
  },
];

const PLAYER_SPECS: FeatureSpec[] = [
  {
    key: "player_default_language",
    title: "Langue de lecture par défaut",
    description: "Version sélectionnée automatiquement à l'ouverture d'un épisode.",
    kind: "select",
    tier: "founder",
    defaultValue: "VOSTFR",
    options: [
      { value: "VOSTFR", label: "VOSTFR" },
      { value: "VF", label: "VF" },
    ],
  },
  {
    key: "player_default_width",
    title: "Gabarit du lecteur classique",
    description: "Largeur standard appliquée au lecteur vidéo sur grand écran.",
    kind: "select",
    tier: "founder",
    defaultValue: "classic",
    options: [
      { value: "classic", label: "Classique 16:9 (max-w-6xl)" },
      { value: "theater", label: "Théâtre (max-w-1440px)" },
    ],
  },
  {
    key: "player_autoplay_default",
    title: "Lecture automatique épisode suivant",
    description: "Enchaîne automatiquement l'épisode suivant par défaut.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_ambient_glow_default",
    title: "Halo ambiant autour du lecteur",
    description: "Active le discret éclairage d'ambiance derrière la vidéo.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_cinema_mode_available",
    title: "Mode Cinéma activable",
    description: "Permet aux spectateurs d'assombrir l'interface autour du lecteur.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_keyboard_shortcuts",
    title: "Raccourcis clavier du lecteur",
    description: "Active Espace, flèches, F (plein écran) et N (épisode suivant).",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_resume_timestamp",
    title: "Reprise automatique au timestamp",
    description: "Reprend l'épisode exactement là où l'utilisateur s'est arrêté.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_spoiler_shield_default",
    title: "Bouclier anti-spoilers par défaut",
    description: "Masque les vignettes et résumés des épisodes non visionnés.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "player_data_saver_available",
    title: "Mode économie de données",
    description: "Propose un mode léger limitant les préchargements et effets visuels.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_source_switcher",
    title: "Sélecteur de lecteurs miroirs",
    description: "Permet à l'utilisateur de changer de serveur vidéo en un clic.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_pip_allowed",
    title: "Picture-in-Picture autorisé",
    description: "Autorise la lecture en fenêtre flottante sur navigateurs compatibles.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_skip_intro_sec",
    title: "Durée saut d'opening rapide",
    description: "Durée en secondes du bouton de saut d'introduction.",
    kind: "number",
    tier: "founder",
    defaultValue: 85,
    min: 30,
    max: 120,
    step: 5,
    unit: "s",
  },
  {
    key: "player_save_progress_interval_sec",
    title: "Fréquence sauvegarde progression",
    description: "Intervalle d'enregistrement de l'avancement dans le cloud.",
    kind: "number",
    tier: "founder",
    defaultValue: 15,
    min: 5,
    max: 60,
    step: 5,
    unit: "s",
  },
  {
    key: "player_default_theme",
    title: "Thème d'accent par défaut",
    description: "Palette de couleur initiale pour les nouveaux visiteurs.",
    kind: "select",
    tier: "founder",
    defaultValue: "violet",
    options: [
      { value: "violet", label: "Violet Nocturia" },
      { value: "crimson", label: "Cramoisi" },
      { value: "ocean", label: "Océan" },
      { value: "emerald", label: "Émeraude" },
      { value: "amber", label: "Ambre" },
    ],
  },
  {
    key: "player_default_glass_blur",
    title: "Intensité du flou de surface",
    description: "Réglage initial de transparence et flou d'arrière-plan.",
    kind: "select",
    tier: "founder",
    defaultValue: "normal",
    options: [
      { value: "off", label: "Désactivé" },
      { value: "subtle", label: "Subtil" },
      { value: "normal", label: "Normal" },
    ],
  },
  {
    key: "player_default_radius",
    title: "Arrondi d'interface par défaut",
    description: "Géométrie des cartes et boutons pour les nouveaux utilisateurs.",
    kind: "select",
    tier: "founder",
    defaultValue: "rounded",
    options: [
      { value: "sharp", label: "Angulaire" },
      { value: "rounded", label: "Arrondi" },
      { value: "soft", label: "Doux" },
    ],
  },
  {
    key: "player_episode_grid_default",
    title: "Vue liste d'épisodes par défaut",
    description: "Disposition initiale du sélecteur d'épisodes sous le lecteur.",
    kind: "select",
    tier: "founder",
    defaultValue: "grid",
    options: [
      { value: "grid", label: "Grille numérotée" },
      { value: "list", label: "Liste détaillée" },
    ],
  },
  {
    key: "player_auto_next_countdown_sec",
    title: "Compte à rebours épisode suivant",
    description: "Secondes d'attente avant le lancement automatique de l'épisode suivant.",
    kind: "number",
    tier: "founder",
    defaultValue: 8,
    min: 3,
    max: 20,
    step: 1,
    unit: "s",
  },
  {
    key: "player_allow_report_broken",
    title: "Signalement d'épisode cassé",
    description: "Affiche un lien de signalement rapide vers la communauté.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_sandbox_iframes",
    title: "Sécurisation des lecteurs embarqués",
    description: "Applique la politique referrer et permissions sécurisées sur les iframes.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_mobile_gesture_bar",
    title: "Barre de navigation mobile",
    description: "Affiche la barre d'onglets inférieure sur smartphones.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_preload_posters",
    title: "Préchargement des affiches",
    description: "Optimise le chargement des visuels AniList via preconnect.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "player_action_test_catalogue",
    title: "Ouvrir le catalogue public",
    description: "Accède au catalogue pour contrôler le rendu utilisateur.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_catalogue",
  },
  {
    key: "player_action_preset_eco",
    title: "Optimiser pour faibles connexions",
    description: "Applique le preset économe en bande passante et ressources.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "preset_eco",
  },
  {
    key: "player_action_reset_ux",
    title: "Réinitialiser les réglages par défaut",
    description: "Restaure toutes les préférences d'origine de la plateforme.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "reset_defaults",
  },
];

const COMMUNITY_SPECS: FeatureSpec[] = [
  {
    key: "comm_announcement_enabled",
    title: "Bandeau d'annonce global actif",
    description: "Publie un message d'annonce prioritaire dans les paramètres d'exploitation.",
    kind: "toggle",
    tier: "founder",
    defaultValue: false,
  },
  {
    key: "comm_announcement_title",
    title: "Titre de l'annonce",
    description: "Intitulé court affiché en tête du bandeau d'annonce.",
    kind: "text",
    tier: "founder",
    defaultValue: "Nouvelle mise à jour Nocturia disponible",
  },
  {
    key: "comm_announcement_body",
    title: "Contenu de l'annonce",
    description: "Message d'information destiné aux membres de la communauté.",
    kind: "text",
    tier: "founder",
    defaultValue: "Découvrez le nouveau moteur IA rapide et les améliorations du lecteur.",
  },
  {
    key: "comm_announcement_severity",
    title: "Niveau de l'annonce",
    description: "Ton visuel appliqué au message d'annonce.",
    kind: "select",
    tier: "founder",
    defaultValue: "info",
    options: [
      { value: "info", label: "Information" },
      { value: "success", label: "Nouveauté" },
      { value: "warning", label: "Avertissement" },
      { value: "critical", label: "Urgent" },
    ],
  },
  {
    key: "comm_announcement_cta_label",
    title: "Texte bouton d'action annonce",
    description: "Libellé du bouton optionnel de l'annonce.",
    kind: "text",
    tier: "founder",
    defaultValue: "En savoir plus",
  },
  {
    key: "comm_announcement_cta_url",
    title: "Lien bouton d'action annonce",
    description: "Destination sécurisée (chemin interne /... ou https://).",
    kind: "text",
    tier: "founder",
    defaultValue: "/catalogue",
  },
  {
    key: "comm_announcement_dismissible",
    title: "Annonce fermable par le visiteur",
    description: "Autorise les utilisateurs à masquer le bandeau pour la session.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_discord_widget_enabled",
    title: "Mise en avant Discord dans le footer",
    description: "Affiche les liens vers la communauté Discord sur le site.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_discord_invite_code",
    title: "Code d'invitation Discord",
    description: "Code court de l'invitation Discord officielle Nocturia.",
    kind: "text",
    tier: "founder",
    defaultValue: "B2umQkPBFS",
  },
  {
    key: "comm_changelog_version",
    title: "Numéro de version affiché",
    description: "Identifiant de la release courante de Nocturia.",
    kind: "text",
    tier: "founder",
    defaultValue: "2.4.0",
  },
  {
    key: "comm_changelog_headline",
    title: "Note de version principale",
    description: "Résumé public des nouveautés de la dernière mise à jour.",
    kind: "text",
    tier: "founder",
    defaultValue: "Refonte complète du panel admin, analytique globale et 300 contrôles.",
  },
  {
    key: "comm_welcome_banner_new_users",
    title: "Message de bienvenue nouveaux membres",
    description: "Affiche un accueil personnalisé lors de la première connexion Discord.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_welcome_message",
    title: "Texte de bienvenue",
    description: "Message d'accueil dédié aux membres nouvellement inscrits.",
    kind: "text",
    tier: "founder",
    defaultValue: "Bienvenue sur Nocturia ! Créez votre profil et ajoutez vos animés favoris.",
  },
  {
    key: "comm_feedback_open",
    title: "Collecte de retours ouverte",
    description: "Autorise l'affichage des liens de suggestion et signalement.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_public_roadmap_visible",
    title: "Feuille de route visible",
    description: "Indique aux membres les prochaines évolutions prévues.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_event_mode",
    title: "Thème événementiel communautaire",
    description: "Active un habillage spécial lors des grands événements animés.",
    kind: "select",
    tier: "founder",
    defaultValue: "none",
    options: [
      { value: "none", label: "Aucun" },
      { value: "winter", label: "Hiver / Fêtes" },
      { value: "sakura", label: "Printemps Sakura" },
      { value: "awards", label: "Anime Awards" },
    ],
  },
  {
    key: "comm_footer_status_note",
    title: "Note de pied de page",
    description: "Courte mention affichée sur l'état du projet indépendant.",
    kind: "text",
    tier: "founder",
    defaultValue: "Projet indépendant, gratuit et sans publicité intrusive.",
  },
  {
    key: "comm_allow_profile_sharing",
    title: "Partage des listes communautaires",
    description: "Autorise l'export ou le partage de statistiques de visionnage.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_allow_anime_polls",
    title: "Sondages saisonniers actifs",
    description: "Active les votes communautaires sur les animés de la saison.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "comm_staff_contact_label",
    title: "Libellé contact équipe",
    description: "Nom du canal de support communiqué aux utilisateurs.",
    kind: "text",
    tier: "staff",
    defaultValue: "Support Discord #aide-nocturia",
  },
  {
    key: "comm_max_announcement_chars",
    title: "Longueur max d'une annonce",
    description: "Nombre maximal de caractères autorisés pour garder un bandeau lisible.",
    kind: "number",
    tier: "founder",
    defaultValue: 220,
    min: 60,
    max: 500,
    step: 20,
    unit: "car.",
  },
  {
    key: "comm_auto_archive_hours",
    title: "Durée d'affichage annonce",
    description: "Durée de visibilité cible d'une annonce avant archivage manuel.",
    kind: "number",
    tier: "founder",
    defaultValue: 72,
    min: 1,
    max: 720,
    step: 6,
    unit: "heures",
  },
  {
    key: "comm_action_preview_broadcast",
    title: "Prévisualiser l'annonce globale",
    description: "Ouvre la section Site & Annonces pour voir le rendu visiteur.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_site",
  },
  {
    key: "comm_action_copy_discord_changelog",
    title: "Copier le changelog format Discord",
    description: "Copie la note de version formatée pour publication immédiate sur Discord.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "copy_changelog",
  },
  {
    key: "comm_action_copy_exec_discord",
    title: "Copier les stats communautaires",
    description: "Copie les chiffres clés d'audience pour partage à l'équipe.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "copy_exec_summary",
  },
];

const AUDIT_SPECS: FeatureSpec[] = [
  {
    key: "audit_enabled",
    title: "Journalisation d'audit serveur",
    description: "Enregistre toutes les opérations sensibles dans le journal d'audit.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "audit_max_entries",
    title: "Capacité du tampon d'audit",
    description: "Nombre maximal d'événements conservés dans l'historique temps réel.",
    kind: "number",
    tier: "founder",
    defaultValue: 500,
    min: 50,
    max: 2000,
    step: 50,
    unit: "entrées",
  },
  {
    key: "audit_capture_config_changes",
    title: "Tracer les changements de configuration",
    description: "Enregistre chaque modification d'une des 300 fonctionnalités.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "audit_capture_health_probes",
    title: "Tracer les sondes manuelles",
    description: "Consigne les diagnostics d'infrastructure lancés par l'équipe.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "audit_capture_exports",
    title: "Tracer les téléchargements d'exports",
    description: "Enregistre chaque export CSV ou JSON déclenché depuis le panel.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "audit_capture_bulk_actions",
    title: "Tracer les actions groupées",
    description: "Journalise le détail des opérations de modération par lot.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "audit_default_severity_filter",
    title: "Filtre de sévérité par défaut",
    description: "Niveau minimal affiché à l'ouverture du journal d'audit.",
    kind: "select",
    tier: "staff",
    defaultValue: "all",
    options: [
      { value: "all", label: "Tous les niveaux" },
      { value: "info", label: "Information" },
      { value: "success", label: "Succès" },
      { value: "warning", label: "Avertissement" },
      { value: "error", label: "Erreur" },
    ],
  },
  {
    key: "audit_show_actor_id",
    title: "Afficher l'ID de l'opérateur",
    description: "Affiche l'identifiant Discord de l'admin auteur de chaque action.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "audit_show_iso_timestamps",
    title: "Horodatages ISO précis",
    description: "Affiche les dates complètes à la seconde près dans les logs.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "audit_live_stream_paused",
    title: "Mettre en pause l'auto-actualisation logs",
    description: "Fige la liste des logs pendant une analyse approfondie.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "audit_export_format_default",
    title: "Format d'export privilégié",
    description: "Format par défaut pour les téléchargements rapides d'audit.",
    kind: "select",
    tier: "staff",
    defaultValue: "json",
    options: [
      { value: "json", label: "JSON structuré" },
      { value: "csv", label: "CSV tableur" },
      { value: "ndjson", label: "NDJSON (lignes)" },
    ],
  },
  {
    key: "audit_keyboard_cmdk_enabled",
    title: "Raccourci Ctrl+K / ⌘K actif",
    description: "Active la palette de commande rapide partout dans le dashboard.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "audit_sidebar_collapsed_default",
    title: "Barre latérale réduite par défaut",
    description: "Démarre le panneau avec la navigation latérale compacte.",
    kind: "toggle",
    tier: "staff",
    defaultValue: false,
  },
  {
    key: "audit_show_feature_ids",
    title: "Afficher les codes F001–F300",
    description: "Affiche l'identifiant unique de chaque fonctionnalité dans la matrice.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "audit_confirm_reset_defaults",
    title: "Protection avant réinitialisation totale",
    description: "Demande une confirmation explicite avant de remettre les 300 réglages à zéro.",
    kind: "toggle",
    tier: "founder",
    defaultValue: true,
  },
  {
    key: "audit_diff_only_modified",
    title: "Inspecteur Diff : modifiés uniquement",
    description: "N'affiche que les paramètres divergents de la configuration d'origine.",
    kind: "toggle",
    tier: "staff",
    defaultValue: true,
  },
  {
    key: "audit_action_export_audit_json",
    title: "Exporter l'audit complet (JSON)",
    description: "Télécharge l'intégralité du journal d'audit au format JSON.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_audit_json",
  },
  {
    key: "audit_action_export_audit_csv",
    title: "Exporter l'audit complet (CSV)",
    description: "Télécharge le journal d'audit prêt pour Excel / Google Sheets.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_audit_csv",
  },
  {
    key: "audit_action_export_config",
    title: "Exporter la configuration (JSON)",
    description: "Sauvegarde l'état actuel des 300 contrôles dans un fichier JSON.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "export_config_json",
  },
  {
    key: "audit_action_copy_config",
    title: "Copier le JSON de configuration",
    description: "Copie le snapshot de configuration actif dans le presse-papiers.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "copy_config_json",
  },
  {
    key: "audit_action_open_diff",
    title: "Comparer les réglages modifiés",
    description: "Ouvre l'inspecteur de différences dans la section Audit & Outils.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_diff_tool",
  },
  {
    key: "audit_action_open_snowflake",
    title: "Décodeur Snowflake Discord",
    description: "Décode la date exacte et les métadonnées de n'importe quel ID Discord.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "open_snowflake_tool",
  },
  {
    key: "audit_action_clear_audit",
    title: "Vider le journal d'audit serveur",
    description: "Purge le journal d'audit en mémoire (réservé au Fondateur).",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "clear_audit",
  },
  {
    key: "audit_action_reset_all_config",
    title: "Réinitialiser les 300 réglages",
    description: "Restaure les valeurs d'usine pour toute la matrice de contrôle.",
    kind: "action",
    tier: "founder",
    defaultValue: "ready",
    actionKind: "reset_defaults",
  },
  {
    key: "audit_action_goto_audit",
    title: "Ouvrir l'espace Audit & Outils",
    description: "Accède aux journaux, comparateur de config et outils développeur.",
    kind: "action",
    tier: "staff",
    defaultValue: "ready",
    actionKind: "navigate_audit",
  },
];

export const ADMIN_FEATURES: readonly AdminFeature[] = Object.freeze([
  ...buildDomainFeatures("overview", 1, OVERVIEW_SPECS),
  ...buildDomainFeatures("analytics", 26, ANALYTICS_SPECS),
  ...buildDomainFeatures("catalog", 51, CATALOG_SPECS),
  ...buildDomainFeatures("accounts", 76, ACCOUNTS_SPECS),
  ...buildDomainFeatures("rbac", 101, RBAC_SPECS),
  ...buildDomainFeatures("moderation", 126, MODERATION_SPECS),
  ...buildDomainFeatures("health", 151, HEALTH_SPECS),
  ...buildDomainFeatures("site", 176, SITE_SPECS),
  ...buildDomainFeatures("ai", 201, AI_SPECS),
  ...buildDomainFeatures("player", 226, PLAYER_SPECS),
  ...buildDomainFeatures("community", 251, COMMUNITY_SPECS),
  ...buildDomainFeatures("audit", 276, AUDIT_SPECS),
]);

const FEATURE_BY_KEY = new Map<string, AdminFeature>(
  ADMIN_FEATURES.map((feature) => [feature.key, feature]),
);

export const ADMIN_PRESETS: readonly AdminPreset[] = [
  {
    id: "production",
    label: "Production standard",
    description: "Équilibre optimal entre performances, confort utilisateur et sécurité.",
    tier: "founder",
    overrides: {
      overview_auto_refresh: true,
      overview_refresh_interval_sec: 60,
      accounts_allow_new_signups: true,
      site_read_only_mode: false,
      mod_escalation_level: "normal",
      ai_enabled_global: true,
      ai_rate_limit_rpm: 40,
      health_slow_threshold_ms: 1200,
    },
  },
  {
    id: "high_security",
    label: "Haute sécurité",
    description: "Durcit les quotas, impose les motifs et active l'audit complet.",
    tier: "founder",
    overrides: {
      rbac_owner_shield: true,
      rbac_self_action_lock: true,
      rbac_staff_can_bulk_moderate: false,
      rbac_confirm_role_promotion: true,
      mod_escalation_level: "strict",
      mod_require_ban_reason: true,
      mod_kick_on_ban: true,
      mod_rate_limit_api_per_min: 60,
      mod_rate_limit_auth_per_min: 8,
      mod_audit_every_inspection: true,
      accounts_min_discord_age_days: 7,
      ai_require_auth_for_chat: true,
    },
  },
  {
    id: "strict_moderation",
    label: "Modération renforcée",
    description: "Vigilance accrue sur les inscriptions rapides et les comptes suspects.",
    tier: "founder",
    overrides: {
      mod_escalation_level: "lockdown",
      mod_flag_rapid_signups: true,
      mod_rapid_signup_threshold: 20,
      mod_auto_tag_suspicious: true,
      mod_require_ban_reason: true,
      mod_require_confirm_unban: true,
      accounts_highlight_new_7d: true,
      audit_capture_bulk_actions: true,
    },
  },
  {
    id: "eco",
    label: "Éco-ressources",
    description: "Réduit la fréquence des sondes et économise les quotas externes.",
    tier: "founder",
    overrides: {
      overview_auto_refresh: false,
      overview_refresh_interval_sec: 300,
      catalog_cache_ttl_min: 60,
      catalog_prefetch_next_ep: false,
      ai_max_tokens_per_reply: 1024,
      ai_enable_proactive_insights: false,
      player_ambient_glow_default: false,
      player_default_glass_blur: "off",
      site_enable_cinema_intro: false,
      health_probe_kitsu_enabled: false,
    },
  },
  {
    id: "maintenance",
    label: "Préparation maintenance",
    description: "Active le mode lecture seule et prépare l'annonce de maintenance.",
    tier: "founder",
    overrides: {
      site_maintenance_scheduled: true,
      site_maintenance_eta_min: 30,
      site_read_only_mode: true,
      accounts_allow_new_signups: false,
      comm_announcement_enabled: true,
      comm_announcement_severity: "warning",
      comm_announcement_title: "Maintenance planifiée imminente",
      comm_announcement_body:
        "Une opération technique est prévue sous peu. Merci de votre patience.",
    },
  },
];

export function countAdminFeatures(): number {
  return ADMIN_FEATURES.length;
}

export function getFeatureByKey(key: string): AdminFeature | undefined {
  return FEATURE_BY_KEY.get(key);
}

export function getDefaultFeatureValues(): Record<string, AdminFeatureValue> {
  const values: Record<string, AdminFeatureValue> = {};
  for (const feature of ADMIN_FEATURES) {
    if (feature.kind !== "action") {
      values[feature.key] = feature.defaultValue;
    }
  }
  return values;
}

export interface FeaturePatchValidation {
  validPatch: Record<string, AdminFeatureValue>;
  rejected: Array<{ key: string; reason: string }>;
}

export function validateFeaturePatch(
  rawPatch: Record<string, unknown>,
  isFounder: boolean,
): FeaturePatchValidation {
  const validPatch: Record<string, AdminFeatureValue> = {};
  const rejected: Array<{ key: string; reason: string }> = [];

  for (const [key, rawValue] of Object.entries(rawPatch)) {
    const feature = FEATURE_BY_KEY.get(key);
    if (!feature) {
      rejected.push({ key, reason: "Fonctionnalité inconnue" });
      continue;
    }
    if (feature.kind === "action") {
      rejected.push({ key, reason: "Les actions ne sont pas des réglages persistants" });
      continue;
    }
    if (feature.tier === "founder" && !isFounder) {
      rejected.push({ key, reason: "Réservé au Fondateur" });
      continue;
    }

    if (feature.kind === "toggle") {
      if (typeof rawValue !== "boolean") {
        rejected.push({ key, reason: "Valeur booléenne attendue" });
        continue;
      }
      validPatch[key] = rawValue;
    } else if (feature.kind === "number") {
      const numeric = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (!Number.isFinite(numeric)) {
        rejected.push({ key, reason: "Valeur numérique invalide" });
        continue;
      }
      const min = feature.min ?? -Infinity;
      const max = feature.max ?? Infinity;
      validPatch[key] = Math.min(max, Math.max(min, numeric));
    } else if (feature.kind === "select") {
      if (typeof rawValue !== "string") {
        rejected.push({ key, reason: "Option textuelle attendue" });
        continue;
      }
      const allowed = feature.options?.some((opt) => opt.value === rawValue) ?? false;
      if (!allowed) {
        rejected.push({ key, reason: "Option non autorisée" });
        continue;
      }
      validPatch[key] = rawValue;
    } else if (feature.kind === "text") {
      if (typeof rawValue !== "string") {
        rejected.push({ key, reason: "Texte attendu" });
        continue;
      }
      const trimmed = Array.from(rawValue)
        .filter((ch) => {
          const code = ch.charCodeAt(0);
          return code >= 0x20 && code !== 0x7f;
        })
        .join("")
        .slice(0, 320);
      validPatch[key] = trimmed;
    }
  }

  return { validPatch, rejected };
}

export function applyAdminPreset(
  presetId: string,
  currentValues: Record<string, AdminFeatureValue>,
): Record<string, AdminFeatureValue> {
  if (presetId === "defaults") {
    return getDefaultFeatureValues();
  }
  const preset = ADMIN_PRESETS.find((item) => item.id === presetId);
  if (!preset) return { ...currentValues };
  return {
    ...currentValues,
    ...preset.overrides,
  };
}

export function diffFeatureConfigs(
  currentValues: Record<string, AdminFeatureValue>,
): FeatureDiffEntry[] {
  const diffs: FeatureDiffEntry[] = [];
  for (const feature of ADMIN_FEATURES) {
    if (feature.kind === "action") continue;
    const current = currentValues[feature.key] ?? feature.defaultValue;
    if (current !== feature.defaultValue) {
      diffs.push({
        id: feature.id,
        key: feature.key,
        title: feature.title,
        domain: feature.domain,
        defaultValue: feature.defaultValue,
        currentValue: current,
      });
    }
  }
  return diffs;
}

export interface FilterFeaturesOptions {
  query?: string;
  domain?: AdminDomainId | "all";
  kind?: AdminFeatureKind | "all";
  tier?: AdminPermissionTier | "all";
  modifiedOnly?: boolean;
  values?: Record<string, AdminFeatureValue>;
}

export function filterAdminFeatures(
  features: readonly AdminFeature[],
  options: FilterFeaturesOptions,
): AdminFeature[] {
  const normalizedQuery = (options.query ?? "").trim().toLowerCase();
  const domain = options.domain ?? "all";
  const kind = options.kind ?? "all";
  const tier = options.tier ?? "all";
  const modifiedOnly = Boolean(options.modifiedOnly);
  const values = options.values ?? {};

  return features.filter((feature) => {
    if (domain !== "all" && feature.domain !== domain) return false;
    if (kind !== "all" && feature.kind !== kind) return false;
    if (tier !== "all" && feature.tier !== tier) return false;
    if (modifiedOnly) {
      if (feature.kind === "action") return false;
      const current = values[feature.key] ?? feature.defaultValue;
      if (current === feature.defaultValue) return false;
    }
    if (normalizedQuery) {
      const haystack =
        `${feature.id} ${feature.title} ${feature.description} ${feature.key} ${feature.domain}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });
}

export function computeLatencyPercentiles(values: number[]): LatencyPercentiles {
  const clean = values
    .filter((v) => Number.isFinite(v) && v >= 0)
    .map((v) => Math.round(v))
    .sort((a, b) => a - b);

  if (clean.length === 0) {
    return { min: 0, p50: 0, avg: 0, p95: 0, max: 0, count: 0 };
  }

  const sum = clean.reduce((acc, value) => acc + value, 0);
  const p50Index = Math.floor((clean.length - 1) * 0.5);
  const p95Index = Math.min(clean.length - 1, Math.ceil(clean.length * 0.95) - 1);

  return {
    min: clean[0] ?? 0,
    p50: clean[p50Index] ?? 0,
    avg: Math.round(sum / clean.length),
    p95: clean[p95Index] ?? 0,
    max: clean[clean.length - 1] ?? 0,
    count: clean.length,
  };
}

const DISCORD_EPOCH = 1420070400000n;

export function decodeDiscordSnowflake(rawId: string): DecodedSnowflake {
  const trimmed = rawId.trim();
  if (!/^\d{17,20}$/.test(trimmed)) {
    return {
      valid: false,
      discordId: trimmed,
      timestampMs: null,
      createdAt: null,
      ageDays: null,
      workerId: null,
      processId: null,
      increment: null,
    };
  }
  try {
    const id = BigInt(trimmed);
    const timestampMs = Number((id >> 22n) + DISCORD_EPOCH);
    const workerId = Number((id & 0x3e0000n) >> 17n);
    const processId = Number((id & 0x1f000n) >> 12n);
    const increment = Number(id & 0xfffn);
    const ageDays = Math.max(0, Math.floor((Date.now() - timestampMs) / 86_400_000));
    return {
      valid: true,
      discordId: trimmed,
      timestampMs,
      createdAt: new Date(timestampMs).toISOString(),
      ageDays,
      workerId,
      processId,
      increment,
    };
  } catch {
    return {
      valid: false,
      discordId: trimmed,
      timestampMs: null,
      createdAt: null,
      ageDays: null,
      workerId: null,
      processId: null,
      increment: null,
    };
  }
}

export function escapeCsvCell(value: unknown, formulaProtection = true): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (formulaProtection && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvDocument(
  headers: string[],
  rows: Array<Array<unknown>>,
  formulaProtection = true,
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h, formulaProtection)).join(",");
  const bodyLines = rows.map((row) =>
    row.map((cell) => escapeCsvCell(cell, formulaProtection)).join(","),
  );
  return [headerLine, ...bodyLines].join("\r\n");
}

export interface DerivedSiteMetrics {
  active24hRatePct: number;
  banRatePct: number;
  staffRatioPct: number;
  avgProfilesPerUser: number;
  avgEpisodesPerUser: number;
  avgListPerUser: number;
}

export function computeDerivedSiteMetrics(counts: {
  users: number;
  banned: number;
  active24h: number;
  staff: number;
  profiles: number;
  history: number;
  list: number;
}): DerivedSiteMetrics {
  const safeUsers = Math.max(1, counts.users);
  const round1 = (value: number) => Math.round(value * 10) / 10;

  return {
    active24hRatePct: counts.users > 0 ? round1((counts.active24h / safeUsers) * 100) : 0,
    banRatePct: counts.users > 0 ? round1((counts.banned / safeUsers) * 100) : 0,
    staffRatioPct: counts.users > 0 ? round1((counts.staff / safeUsers) * 100) : 0,
    avgProfilesPerUser: counts.users > 0 ? round1(counts.profiles / safeUsers) : 0,
    avgEpisodesPerUser: counts.users > 0 ? round1(counts.history / safeUsers) : 0,
    avgListPerUser: counts.users > 0 ? round1(counts.list / safeUsers) : 0,
  };
}
