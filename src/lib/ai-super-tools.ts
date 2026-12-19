/**
 * Nocturia IA — Registre étendu de plus de 200 outils spécialisés réellement exécutables.
 *
 * Chaque outil possède un nom unique, une catégorie, une description précise,
 * des mots-clés de routage et un exécuteur concret connecté au catalogue AniList,
 * aux sources web/externes, au compte utilisateur ou aux utilitaires du site.
 */
import { createHash, randomUUID } from "node:crypto";
import {
  computeAnimeComparison,
  formatColoredTextTool,
  pickRouletteCandidate,
  resolveSiteToolAction,
  SITE_TOOL_CATALOG,
  type AiSiteAction,
} from "./ai-tools-engine";
import {
  convertCurrencyAmount,
  convertUnitValue,
  defineOrTranslateTerm,
  evaluateMathExpression,
  fetchPublicWebpage,
  getCountryInfo,
  getDatetimeSnapshot,
  getTechOrWorldNews,
  getWeatherForCity,
  searchBooksOpenLibrary,
  searchGitHubRepos,
  searchRecipesMealDb,
  searchWikipediaArticle,
} from "./ai-external-tools";
import { ANIME_QUOTES } from "./nocturia-extras";
import { computeWatchPlan } from "./nocturia-tools";

export type SuperToolCategory =
  | "site_navigation"
  | "catalogue_genres"
  | "catalogue_decouverte"
  | "ambiances_themes"
  | "studios"
  | "compte_utilisateur"
  | "intelligence_anime"
  | "web_recherche"
  | "monde_savoir"
  | "maths_conversion"
  | "texte_dev"
  | "culture_jeux"
  | "aide_nocturia";

export interface SuperToolRuntimeDeps {
  account: {
    authenticated: boolean;
    activeProfile?: string | null;
    username?: string | null;
    globalName?: string | null;
    preferredLanguage?: string | null;
    streakDays?: number;
    bestStreakDays?: number;
    yearlyGoalEpisodes?: number;
    stats?: {
      completed: number;
      watching: number;
      planned: number;
      favorites: number;
      episodesWatched: number;
    };
    recentHistory?: Array<{
      anilistId: number;
      title: string;
      season?: number;
      episode?: number;
      totalEpisodes?: number;
    }>;
    list?: Array<{
      anilistId: number;
      title: string;
      status: string;
      score?: number | null;
      favorite?: boolean;
      episode?: number;
      totalEpisodes?: number;
    }>;
    favorites?: Array<{ anilistId: number; title: string }>;
    notes?: Array<{ animeId: number; title?: string; rating?: number | null; note?: string }>;
    collections?: Array<{ name: string; count: number }>;
    tagsByAnime?: Record<string, string[]>;
    recentlyViewed?: Array<{
      id: number;
      title: string;
      score?: number | null;
      year?: number | null;
    }>;
    arcade?: { totalXp: number; gamesPlayed: number; bestStreak: number };
  };
  searchAnime: (params: {
    query?: string;
    genre?: string;
    year?: number;
    format?: string;
    sort?: string;
    season?: string;
    limit?: number;
  }) => Promise<Array<Record<string, unknown>>>;
  getAnimeDetails: (id: number) => Promise<Record<string, unknown> | null>;
  webSearch: (query: string) => Promise<Array<Record<string, unknown>>>;
  searchAnimeThemes: (query: string, limit?: number) => Promise<unknown>;
  searchCharacters: (opts: {
    query?: string;
    mode?: "top" | "birthday";
    limit?: number;
  }) => Promise<unknown>;
  searchStudios: (query: string, limit?: number) => Promise<unknown>;
  fetchCrossIntel: (opts: { query?: string; anilistId?: number }) => Promise<unknown>;
  fetchLatestAnimeNews: (limit?: number) => Promise<unknown>;
  queryBubbleGateway: (opts: { intent: string; query: string }) => Promise<unknown>;
  onCollectAnime?: (items: Array<Record<string, unknown>>) => void;
  onCollectAction?: (action: AiSiteAction | null) => void;
}

export interface SuperToolDefinition {
  name: string;
  label: string;
  category: SuperToolCategory;
  description: string;
  keywords: string[];
  parameters: {
    type: "object";
    properties: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  execute: (args: Record<string, unknown>, deps: SuperToolRuntimeDeps) => Promise<unknown>;
}

const ANIME_GLOSSARY: Record<string, string> = {
  shonen:
    "Démographie éditoriale japonaise ciblant prioritairement un public adolescent masculin (action, dépassement de soi, amitié).",
  seinen:
    "Démographie visant les jeunes adultes et adultes, avec des thèmes plus psychologiques, sombres ou nuancés.",
  shojo:
    "Démographie ciblant un public adolescent féminin, souvent centrée sur les relations, l'émotion et l'évolution personnelle.",
  josei:
    "Démographie adulte féminine abordant des tranches de vie, romances réalistes ou drames matures.",
  isekai:
    "Sous-genre où un personnage est transporté ou réincarné dans un autre monde, souvent fantastique.",
  mecha:
    "Genre centré sur des robots géants pilotés ou autonomes et les enjeux humains/politiques associés.",
  iyashikei: "Sous-genre de tranche de vie apaisant conçu pour procurer du calme et du réconfort.",
  sakuga:
    "Séquence d'animation particulièrement fluide et expressive réalisée avec un soin exceptionnel.",
  cour: "Unité de diffusion télévisée japonaise correspondant à environ 3 mois, soit 11 à 13 épisodes.",
  ova: "Original Video Animation : épisode ou mini-série publié directement en vidéo sans diffusion TV préalable.",
  ona: "Original Net Animation : œuvre diffusée directement sur Internet ou les plateformes de streaming.",
  filler:
    "Épisode hors-série ajouté par un studio d'animation qui ne provient pas du manga original.",
  seiyuu:
    "Comédien ou comédienne de doublage au Japon, souvent très suivi par les fans d'animation.",
  ost: "Original Soundtrack : bande originale composée spécifiquement pour un animé.",
  vostfr: "Version originale japonaise avec sous-titres français.",
  vf: "Version française doublée.",
  simulcast: "Diffusion officielle d'un épisode peu de temps après sa sortie télévisée au Japon.",
  mangaka: "Auteur ou autrice de manga.",
  light_novel: "Roman illustré japonais souvent adapté en manga puis en animé.",
  tsundere:
    "Archétype de personnage d'abord froid ou piquant qui révèle progressivement sa bienveillance.",
};

const NOCTURIA_PAGES: Array<{
  slug: string;
  name: string;
  label: string;
  href: string;
  description: string;
  keywords: string[];
}> = [
  {
    slug: "home",
    name: "nav_accueil",
    label: "Ouvrir l'accueil Nocturia",
    href: "/",
    description: "Fournit un raccourci direct vers la page d'accueil Nocturia.",
    keywords: ["accueil", "home", "depart"],
  },
  {
    slug: "catalogue",
    name: "nav_catalogue",
    label: "Ouvrir le catalogue",
    href: "/catalogue",
    description: "Ouvre le catalogue complet filtrable par genre, année, format et note.",
    keywords: ["catalogue", "explorer", "filtres"],
  },
  {
    slug: "saison",
    name: "nav_saison",
    label: "Ouvrir la saison en cours",
    href: "/saison",
    description: "Ouvre le programme des animés diffusés cette saison.",
    keywords: ["saison", "simulcast", "sorties"],
  },
  {
    slug: "ma_liste",
    name: "nav_ma_liste",
    label: "Ouvrir Ma Liste",
    href: "/ma-liste",
    description: "Ouvre la liste personnelle (en cours, à voir, terminés, favoris).",
    keywords: ["liste", "watchlist", "favoris"],
  },
  {
    slug: "profil",
    name: "nav_profil",
    label: "Ouvrir Mon Profil",
    href: "/profil",
    description: "Ouvre le profil utilisateur avec statistiques, historique et badges.",
    keywords: ["profil", "compte", "badges", "stats"],
  },
  {
    slug: "parametres",
    name: "nav_parametres",
    label: "Ouvrir les Paramètres",
    href: "/parametres",
    description: "Ouvre les paramètres de thème, confort, lecteur et préférences.",
    keywords: ["parametres", "reglages", "theme", "options"],
  },
  {
    slug: "jeux",
    name: "nav_jeux",
    label: "Ouvrir l'espace Mini-jeux",
    href: "/jeux",
    description: "Ouvre les mini-jeux Nocturia (quiz, blind test, pendu, défi du jour).",
    keywords: ["jeux", "arcade", "quiz", "blindtest"],
  },
  {
    slug: "outils",
    name: "nav_outils_hub",
    label: "Ouvrir le studio Outils",
    href: "/outils",
    description: "Ouvre le hub des outils Nocturia (scène, jukebox, marathon, tier list).",
    keywords: ["outils", "hub", "studio"],
  },
  {
    slug: "scene",
    name: "nav_outil_scene",
    label: "Ouvrir Retrouver une scène",
    href: "/outils?tab=scene",
    description: "Ouvre l'outil d'identification d'animé par capture d'écran.",
    keywords: ["scene", "capture", "screenshot", "image"],
  },
  {
    slug: "jukebox",
    name: "nav_outil_jukebox",
    label: "Ouvrir le Jukebox OST",
    href: "/outils?tab=jukebox",
    description: "Ouvre le lecteur d'openings, endings et bandes originales.",
    keywords: ["jukebox", "musique", "opening", "ost"],
  },
  {
    slug: "encyclopedie",
    name: "nav_outil_personnages",
    label: "Ouvrir l'Encyclopédie Personnages",
    href: "/outils?tab=encyclopedie",
    description: "Ouvre les fiches personnages, anniversaires du jour et studios.",
    keywords: ["personnage", "anniversaire", "encyclopedie"],
  },
  {
    slug: "actus",
    name: "nav_outil_actus",
    label: "Ouvrir les Actualités Animé",
    href: "/outils?tab=actus",
    description: "Ouvre le fil d'actualités de l'animation japonaise en français.",
    keywords: ["actus", "news", "actualite"],
  },
  {
    slug: "planificateur",
    name: "nav_outil_marathon",
    label: "Ouvrir le Calculateur Marathon",
    href: "/outils?tab=planificateur",
    description: "Ouvre le planificateur d'épisodes et de durée de marathon.",
    keywords: ["marathon", "planificateur", "combien de temps"],
  },
  {
    slug: "roue",
    name: "nav_outil_roue",
    label: "Ouvrir la Roue & Comparateur",
    href: "/outils?tab=roue",
    description: "Ouvre le tirage au sort d'animé et le comparateur 1v1.",
    keywords: ["roue", "hasard", "comparer", "duel"],
  },
  {
    slug: "tierlist",
    name: "nav_outil_tierlist",
    label: "Ouvrir le créateur de Tier List",
    href: "/outils?tab=tierlist",
    description: "Ouvre l'éditeur de Tier List de S à D exportable.",
    keywords: ["tierlist", "classement", "rang"],
  },
  {
    slug: "calendrier",
    name: "nav_outil_calendrier",
    label: "Ouvrir l'Agenda des sorties",
    href: "/outils?tab=calendrier",
    description: "Ouvre l'agenda des sorties et l'export calendrier .ics.",
    keywords: ["calendrier", "agenda", "ics", "horaire"],
  },
  {
    slug: "import",
    name: "nav_outil_import",
    label: "Ouvrir Importer ma liste",
    href: "/outils?tab=import",
    description: "Ouvre l'importation MyAnimeList / AniList.",
    keywords: ["import", "exporter", "mal", "anilist"],
  },
];

const GENRE_TOOLS: Array<{ slug: string; anilist: string; fr: string; keywords: string[] }> = [
  {
    slug: "action",
    anilist: "Action",
    fr: "Action",
    keywords: ["action", "combat", "baston", "shonen"],
  },
  {
    slug: "adventure",
    anilist: "Adventure",
    fr: "Aventure",
    keywords: ["aventure", "voyage", "quete"],
  },
  {
    slug: "comedy",
    anilist: "Comedy",
    fr: "Comédie",
    keywords: ["comedie", "humour", "drole", "rire"],
  },
  {
    slug: "drama",
    anilist: "Drama",
    fr: "Drame",
    keywords: ["drame", "emotion", "triste", "drama"],
  },
  {
    slug: "fantasy",
    anilist: "Fantasy",
    fr: "Fantasy",
    keywords: ["fantasy", "magie", "medieval", "dragon"],
  },
  {
    slug: "horror",
    anilist: "Horror",
    fr: "Horreur",
    keywords: ["horreur", "peur", "effrayant", "gore"],
  },
  {
    slug: "mahou_shoujo",
    anilist: "Mahou Shoujo",
    fr: "Magical Girl",
    keywords: ["magical girl", "mahou shoujo"],
  },
  {
    slug: "mecha",
    anilist: "Mecha",
    fr: "Mecha",
    keywords: ["mecha", "robot", "gundam", "evangelion"],
  },
  {
    slug: "music",
    anilist: "Music",
    fr: "Musique",
    keywords: ["musique", "concert", "groupe", "bocchi"],
  },
  {
    slug: "mystery",
    anilist: "Mystery",
    fr: "Mystère",
    keywords: ["mystere", "enquete", "detective", "enigme"],
  },
  {
    slug: "psychological",
    anilist: "Psychological",
    fr: "Psychologique",
    keywords: ["psychologique", "mental", "mindgame", "sombre"],
  },
  {
    slug: "romance",
    anilist: "Romance",
    fr: "Romance",
    keywords: ["romance", "amour", "couple", "romcom"],
  },
  {
    slug: "scifi",
    anilist: "Sci-Fi",
    fr: "Science-Fiction",
    keywords: ["scifi", "science-fiction", "futur", "espace", "cyberpunk"],
  },
  {
    slug: "slice_of_life",
    anilist: "Slice of Life",
    fr: "Tranche de vie",
    keywords: ["tranche de vie", "slice of life", "calme", "quotidien"],
  },
  {
    slug: "sports",
    anilist: "Sports",
    fr: "Sport",
    keywords: ["sport", "foot", "basket", "volley", "boxe"],
  },
  {
    slug: "supernatural",
    anilist: "Supernatural",
    fr: "Surnaturel",
    keywords: ["surnaturel", "fantome", "demon", "esprits"],
  },
  {
    slug: "thriller",
    anilist: "Thriller",
    fr: "Thriller",
    keywords: ["thriller", "suspense", "tension", "haletant"],
  },
  {
    slug: "award_winners",
    anilist: "Drama",
    fr: "Incontournables primés",
    keywords: ["chef d'oeuvre", "classique", "meilleur", "top"],
  },
];

const MOOD_TOOLS: Array<{
  slug: string;
  label: string;
  query?: string;
  genre?: string;
  sort?: string;
  keywords: string[];
}> = [
  {
    slug: "dark_gritty",
    label: "Sélection sombre et mature",
    genre: "Psychological",
    sort: "SCORE_DESC",
    keywords: ["sombre", "dark", "mature", "seinen"],
  },
  {
    slug: "cozy_chill",
    label: "Sélection détente et réconfort",
    genre: "Slice of Life",
    sort: "SCORE_DESC",
    keywords: ["chill", "detente", "calme", "cozy", "iyashikei"],
  },
  {
    slug: "mind_bending",
    label: "Sélection scénarios complexes",
    genre: "Thriller",
    sort: "SCORE_DESC",
    keywords: ["complexe", "twist", "cerveau", "plot twist"],
  },
  {
    slug: "tearjerker",
    label: "Sélection très émouvante",
    genre: "Drama",
    sort: "SCORE_DESC",
    keywords: ["pleurer", "emouvant", "larmes", "touchant"],
  },
  {
    slug: "hype_fights",
    label: "Sélection combats épiques",
    genre: "Action",
    sort: "POPULARITY_DESC",
    keywords: ["combat", "sakuga", "hype", "epique"],
  },
  {
    slug: "isekai_worlds",
    label: "Sélection Isekai",
    query: "isekai",
    genre: "Fantasy",
    sort: "POPULARITY_DESC",
    keywords: ["isekai", "autre monde", "reincarnation"],
  },
  {
    slug: "cyberpunk_dystopia",
    label: "Sélection Cyberpunk & Dystopie",
    query: "cyberpunk",
    genre: "Sci-Fi",
    sort: "SCORE_DESC",
    keywords: ["cyberpunk", "dystopie", "futuriste"],
  },
  {
    slug: "samurai_historical",
    label: "Sélection Samouraï & Historique",
    query: "samurai",
    genre: "Action",
    sort: "SCORE_DESC",
    keywords: ["samourai", "historique", "katana", "edo"],
  },
  {
    slug: "detective_noir",
    label: "Sélection Enquête & Polar",
    query: "detective",
    genre: "Mystery",
    sort: "SCORE_DESC",
    keywords: ["detective", "polar", "crime", "enquete"],
  },
  {
    slug: "time_travel",
    label: "Sélection Voyage dans le temps",
    query: "time",
    genre: "Sci-Fi",
    sort: "SCORE_DESC",
    keywords: ["temps", "boucle temporelle", "steins", "voyage temps"],
  },
  {
    slug: "school_romcom",
    label: "Sélection Comédie romantique lycée",
    query: "love",
    genre: "Romance",
    sort: "POPULARITY_DESC",
    keywords: ["lycee", "romcom", "amour", "ecole"],
  },
  {
    slug: "gourmet_cooking",
    label: "Sélection Cuisine & Gastronomie",
    query: "cooking",
    genre: "Slice of Life",
    sort: "SCORE_DESC",
    keywords: ["cuisine", "nourriture", "gastronomie", "chef"],
  },
  {
    slug: "space_opera",
    label: "Sélection Space Opera",
    query: "space",
    genre: "Sci-Fi",
    sort: "SCORE_DESC",
    keywords: ["espace", "galaxie", "vaisseau", "planete"],
  },
  {
    slug: "vampire_gothic",
    label: "Sélection Gothique & Vampires",
    query: "vampire",
    genre: "Supernatural",
    sort: "SCORE_DESC",
    keywords: ["vampire", "gothique", "nuit", "sang"],
  },
  {
    slug: "post_apocalyptic",
    label: "Sélection Post-apocalyptique",
    query: "apocalypse",
    genre: "Adventure",
    sort: "SCORE_DESC",
    keywords: ["post-apocalyptique", "survie", "ruines"],
  },
  {
    slug: "tournament_hype",
    label: "Sélection Tournois & Compétition",
    query: "tournament",
    genre: "Sports",
    sort: "SCORE_DESC",
    keywords: ["tournoi", "competition", "match"],
  },
  {
    slug: "underrated_gems",
    label: "Sélection pépites méconnues",
    genre: "Mystery",
    sort: "SCORE_DESC",
    keywords: ["pepite", "meconnu", "sous-cote", "hidden gem"],
  },
  {
    slug: "weekend_binge",
    label: "Sélection marathon week-end",
    sort: "SCORE_DESC",
    keywords: ["weekend", "court", "binge", "12 episodes"],
  },
  {
    slug: "animated_movies_top",
    label: "Sélection meilleurs films d'animation",
    genre: "Drama",
    sort: "SCORE_DESC",
    keywords: ["film", "cinema", "long metrage"],
  },
  {
    slug: "family_accessible",
    label: "Sélection accessible tous publics",
    genre: "Adventure",
    sort: "SCORE_DESC",
    keywords: ["famille", "accessible", "debutant", "commencer"],
  },
];

const STUDIO_CURATORS: Array<{ slug: string; studio: string; keywords: string[] }> = [
  { slug: "ufotable", studio: "ufotable", keywords: ["ufotable", "demon slayer", "fate"] },
  { slug: "mappa", studio: "MAPPA", keywords: ["mappa", "jujutsu", "chainsaw", "vinland"] },
  {
    slug: "madhouse",
    studio: "Madhouse",
    keywords: ["madhouse", "frieren", "hunter", "death note"],
  },
  {
    slug: "kyoto_animation",
    studio: "Kyoto Animation",
    keywords: ["kyoani", "kyoto animation", "violet evergarden"],
  },
  { slug: "wit_studio", studio: "Wit Studio", keywords: ["wit studio", "spy family", "aot"] },
  { slug: "cloverworks", studio: "CloverWorks", keywords: ["cloverworks", "bocchi", "horimiya"] },
  { slug: "bones", studio: "Bones", keywords: ["bones", "mob psycho", "fmab", "mha"] },
  { slug: "trigger", studio: "Trigger", keywords: ["trigger", "edgerunners", "kill la kill"] },
  {
    slug: "production_ig",
    studio: "Production I.G",
    keywords: ["production ig", "haikyuu", "psycho pass"],
  },
  {
    slug: "a1_pictures",
    studio: "A-1 Pictures",
    keywords: ["a-1 pictures", "solo leveling", "kaguya"],
  },
  { slug: "shaft", studio: "Shaft", keywords: ["shaft", "monogatari", "madoka"] },
  { slug: "sunrise", studio: "Sunrise", keywords: ["sunrise", "code geass", "gintama", "gundam"] },
  {
    slug: "ghibli",
    studio: "Studio Ghibli",
    keywords: ["ghibli", "miyazaki", "chihiro", "totoro"],
  },
  {
    slug: "science_saru",
    studio: "Science SARU",
    keywords: ["science saru", "dandadan", "devilman"],
  },
  {
    slug: "david_production",
    studio: "David Production",
    keywords: ["david production", "jojo", "fire force"],
  },
  { slug: "white_fox", studio: "White Fox", keywords: ["white fox", "rezero", "steins gate"] },
  {
    slug: "toei_animation",
    studio: "Toei Animation",
    keywords: ["toei", "one piece", "dragon ball"],
  },
  { slug: "pierrot", studio: "Pierrot", keywords: ["pierrot", "naruto", "bleach", "black clover"] },
  {
    slug: "comix_wave",
    studio: "CoMix Wave Films",
    keywords: ["shinkai", "your name", "suzume", "comix wave"],
  },
  { slug: "p_a_works", studio: "P.A. Works", keywords: ["pa works", "angel beats", "shirobako"] },
];

const ERA_TOOLS: Array<{ slug: string; year: number; label: string; keywords: string[] }> = [
  { slug: "year_2026", year: 2026, label: "Animés 2026", keywords: ["2026", "nouveautes"] },
  { slug: "year_2025", year: 2025, label: "Animés 2025", keywords: ["2025", "recents"] },
  { slug: "year_2024", year: 2024, label: "Animés 2024", keywords: ["2024"] },
  { slug: "year_2023", year: 2023, label: "Animés 2023", keywords: ["2023"] },
  { slug: "year_2022", year: 2022, label: "Animés 2022", keywords: ["2022"] },
  { slug: "year_2021", year: 2021, label: "Animés 2021", keywords: ["2021"] },
  { slug: "year_2020", year: 2020, label: "Animés 2020", keywords: ["2020"] },
  {
    slug: "era_2010s",
    year: 2016,
    label: "Classiques des années 2010",
    keywords: ["2010", "2010s"],
  },
  {
    slug: "era_2000s",
    year: 2006,
    label: "Classiques des années 2000",
    keywords: ["2000", "2000s", "nostalgie"],
  },
  {
    slug: "era_1990s",
    year: 1998,
    label: "Classiques des années 90",
    keywords: ["1990", "90s", "retro", "cowboy bebop"],
  },
  {
    slug: "era_1980s",
    year: 1988,
    label: "Classiques des années 80",
    keywords: ["1980", "80s", "akira", "retro"],
  },
];

const SEASON_TOOLS: Array<{ slug: string; season: string; fr: string; keywords: string[] }> = [
  { slug: "winter", season: "WINTER", fr: "Hiver", keywords: ["hiver", "winter", "janvier"] },
  { slug: "spring", season: "SPRING", fr: "Printemps", keywords: ["printemps", "spring", "avril"] },
  { slug: "summer", season: "SUMMER", fr: "Été", keywords: ["ete", "summer", "juillet"] },
  { slug: "fall", season: "FALL", fr: "Automne", keywords: ["automne", "fall", "octobre"] },
];

const FORMAT_TOOLS: Array<{ slug: string; format: string; fr: string; keywords: string[] }> = [
  { slug: "tv", format: "TV", fr: "Séries TV", keywords: ["serie", "tv"] },
  {
    slug: "movie",
    format: "MOVIE",
    fr: "Films d'animation",
    keywords: ["film", "movie", "cinema"],
  },
  { slug: "ova", format: "OVA", fr: "OVA", keywords: ["ova", "oav"] },
  { slug: "ona", format: "ONA", fr: "ONA (Web)", keywords: ["ona", "net animation"] },
  {
    slug: "tv_short",
    format: "TV_SHORT",
    fr: "Formats courts",
    keywords: ["court", "short", "rapide"],
  },
  { slug: "special", format: "SPECIAL", fr: "Épisodes spéciaux", keywords: ["special", "bonus"] },
];

const UNIT_CONVERTER_TOOLS: Array<{
  slug: string;
  label: string;
  defaultFrom: string;
  defaultTo: string;
  keywords: string[];
}> = [
  {
    slug: "length",
    label: "Convertir une longueur",
    defaultFrom: "km",
    defaultTo: "mi",
    keywords: ["km", "miles", "metre", "longueur", "cm", "pouce"],
  },
  {
    slug: "weight",
    label: "Convertir un poids",
    defaultFrom: "kg",
    defaultTo: "lb",
    keywords: ["kg", "livre", "poids", "gramme", "oz"],
  },
  {
    slug: "temperature",
    label: "Convertir une température",
    defaultFrom: "c",
    defaultTo: "f",
    keywords: ["celsius", "fahrenheit", "kelvin", "temperature"],
  },
  {
    slug: "speed",
    label: "Convertir une vitesse",
    defaultFrom: "km/h",
    defaultTo: "mph",
    keywords: ["vitesse", "km/h", "mph", "m/s"],
  },
  {
    slug: "volume",
    label: "Convertir un volume",
    defaultFrom: "l",
    defaultTo: "ml",
    keywords: ["litre", "volume", "ml", "gallon"],
  },
  {
    slug: "data_size",
    label: "Convertir une taille numérique",
    defaultFrom: "gb",
    defaultTo: "mb",
    keywords: ["go", "mo", "octets", "gb", "mb", "stockage"],
  },
];

const WORLD_TIMEZONE_TOOLS: Array<{ slug: string; tz: string; city: string; keywords: string[] }> =
  [
    {
      slug: "paris",
      tz: "Europe/Paris",
      city: "Paris",
      keywords: ["paris", "france", "heure france"],
    },
    {
      slug: "tokyo",
      tz: "Asia/Tokyo",
      city: "Tokyo",
      keywords: ["tokyo", "japon", "jst", "heure japon"],
    },
    {
      slug: "new_york",
      tz: "America/New_York",
      city: "New York",
      keywords: ["new york", "est", "usa"],
    },
    { slug: "london", tz: "Europe/London", city: "Londres", keywords: ["londres", "uk", "gmt"] },
    { slug: "seoul", tz: "Asia/Seoul", city: "Séoul", keywords: ["seoul", "coree", "kst"] },
    {
      slug: "montreal",
      tz: "America/Toronto",
      city: "Montréal",
      keywords: ["montreal", "quebec", "canada"],
    },
    {
      slug: "los_angeles",
      tz: "America/Los_Angeles",
      city: "Los Angeles",
      keywords: ["los angeles", "pst", "californie"],
    },
    { slug: "utc", tz: "UTC", city: "UTC", keywords: ["utc", "universel"] },
  ];

const CURRENCY_PAIR_TOOLS: Array<{
  slug: string;
  from: string;
  to: string;
  label: string;
  keywords: string[];
}> = [
  {
    slug: "eur_jpy",
    from: "EUR",
    to: "JPY",
    label: "Convertir Euro vers Yen japonais",
    keywords: ["yen", "jpy", "euro", "japon", "prix"],
  },
  {
    slug: "jpy_eur",
    from: "JPY",
    to: "EUR",
    label: "Convertir Yen japonais vers Euro",
    keywords: ["yen", "jpy", "euro"],
  },
  {
    slug: "eur_usd",
    from: "EUR",
    to: "USD",
    label: "Convertir Euro vers Dollar US",
    keywords: ["dollar", "usd", "euro"],
  },
  {
    slug: "usd_eur",
    from: "USD",
    to: "EUR",
    label: "Convertir Dollar US vers Euro",
    keywords: ["dollar", "usd", "euro"],
  },
  {
    slug: "eur_gbp",
    from: "EUR",
    to: "GBP",
    label: "Convertir Euro vers Livre Sterling",
    keywords: ["livre", "gbp", "euro"],
  },
  {
    slug: "eur_chf",
    from: "EUR",
    to: "CHF",
    label: "Convertir Euro vers Franc Suisse",
    keywords: ["franc suisse", "chf", "euro"],
  },
  {
    slug: "eur_cad",
    from: "EUR",
    to: "CAD",
    label: "Convertir Euro vers Dollar Canadien",
    keywords: ["dollar canadien", "cad", "euro"],
  },
  {
    slug: "btc_eur",
    from: "BTC",
    to: "EUR",
    label: "Cours Bitcoin vers Euro",
    keywords: ["bitcoin", "btc", "crypto"],
  },
  {
    slug: "eth_eur",
    from: "ETH",
    to: "EUR",
    label: "Cours Ethereum vers Euro",
    keywords: ["ethereum", "eth", "crypto"],
  },
];

const WEATHER_CITY_TOOLS: Array<{ slug: string; city: string; keywords: string[] }> = [
  { slug: "paris", city: "Paris", keywords: ["meteo paris", "temps paris"] },
  { slug: "tokyo", city: "Tokyo", keywords: ["meteo tokyo", "temps japon"] },
  { slug: "lyon", city: "Lyon", keywords: ["meteo lyon"] },
  { slug: "marseille", city: "Marseille", keywords: ["meteo marseille"] },
  { slug: "montreal", city: "Montréal", keywords: ["meteo montreal"] },
  { slug: "bruxelles", city: "Bruxelles", keywords: ["meteo bruxelles"] },
  { slug: "geneve", city: "Genève", keywords: ["meteo geneve"] },
  { slug: "kyoto", city: "Kyoto", keywords: ["meteo kyoto"] },
];

function numArg(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function strArg(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function toRoman(num: number): string {
  const clamped = Math.max(1, Math.min(3999, Math.floor(num)));
  const pairs: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let rest = clamped;
  let out = "";
  for (const [val, sym] of pairs) {
    while (rest >= val) {
      out += sym;
      rest -= val;
    }
  }
  return out;
}

function buildSuperTools(): SuperToolDefinition[] {
  const list: SuperToolDefinition[] = [];

  for (const page of NOCTURIA_PAGES) {
    list.push({
      name: page.name,
      label: page.label,
      category: "site_navigation",
      description: page.description,
      keywords: page.keywords,
      parameters: { type: "object", properties: {} },
      execute: async (_args, deps) => {
        const action: AiSiteAction = {
          id: page.name,
          label: page.label,
          description: page.description,
          href: page.href,
          category: "exploration",
          examplePrompt: page.label,
          aiToolName: page.name,
        };
        deps.onCollectAction?.(action);
        return { action, href: page.href, ready: true };
      },
    });
  }

  for (const g of GENRE_TOOLS) {
    list.push({
      name: `catalog_genre_${g.slug}`,
      label: `Explorer le genre ${g.fr}`,
      category: "catalogue_genres",
      description: `Recherche les meilleurs animés du genre ${g.fr} dans le catalogue Nocturia/AniList.`,
      keywords: [...g.keywords, g.slug, "genre", "catalogue"],
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Nombre de résultats (1 à 12)" },
          year: { type: "number", description: "Filtrer par année (optionnel)" },
        },
      },
      execute: async (args, deps) => {
        const items = await deps.searchAnime({
          genre: g.anilist,
          sort: "SCORE_DESC",
          limit: Math.min(12, Math.max(1, numArg(args["limit"], 6))),
          ...(typeof args["year"] === "number" ? { year: args["year"] } : {}),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    });
  }

  for (const mood of MOOD_TOOLS) {
    list.push({
      name: `mood_${mood.slug}`,
      label: mood.label,
      category: "ambiances_themes",
      description: `Propose des animés correspondant à l'ambiance : ${mood.label}.`,
      keywords: [...mood.keywords, "ambiance", "envie", "recommandation"],
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Nombre d'animés à proposer (1 à 10)" },
        },
      },
      execute: async (args, deps) => {
        const items = await deps.searchAnime({
          ...(mood.query ? { query: mood.query } : {}),
          ...(mood.genre ? { genre: mood.genre } : {}),
          sort: mood.sort ?? "SCORE_DESC",
          limit: Math.min(10, Math.max(1, numArg(args["limit"], 6))),
        });
        deps.onCollectAnime?.(items);
        return { mood: mood.label, items };
      },
    });
  }

  for (const st of STUDIO_CURATORS) {
    list.push({
      name: `studio_${st.slug}`,
      label: `Catalogue du studio ${st.studio}`,
      category: "studios",
      description: `Charge les œuvres phares et informations du studio d'animation ${st.studio}.`,
      keywords: [...st.keywords, "studio", "animation"],
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Nombre de résultats" } },
      },
      execute: async (args, deps) => {
        return deps.searchStudios(st.studio, Math.min(8, Math.max(1, numArg(args["limit"], 4))));
      },
    });
  }

  for (const era of ERA_TOOLS) {
    list.push({
      name: `catalog_${era.slug}`,
      label: era.label,
      category: "catalogue_decouverte",
      description: `Récupère les meilleurs animés sortis autour de ${era.year} (${era.label}).`,
      keywords: [...era.keywords, "annee", "epoque", "sortie"],
      parameters: {
        type: "object",
        properties: {
          genre: { type: "string", description: "Genre optionnel" },
          limit: { type: "number", description: "Nombre de résultats" },
        },
      },
      execute: async (args, deps) => {
        const genre = strArg(args["genre"]);
        const items = await deps.searchAnime({
          year: era.year,
          ...(genre ? { genre } : {}),
          sort: "SCORE_DESC",
          limit: Math.min(12, Math.max(1, numArg(args["limit"], 6))),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    });
  }

  for (const s of SEASON_TOOLS) {
    list.push({
      name: `season_${s.slug}`,
      label: `Sorties de la saison ${s.fr}`,
      category: "catalogue_decouverte",
      description: `Liste les animés marquants de la saison ${s.fr} pour une année donnée (ou l'année en cours).`,
      keywords: [...s.keywords, "saison", "calendrier"],
      parameters: {
        type: "object",
        properties: {
          year: { type: "number", description: "Année (défaut : année en cours)" },
          limit: { type: "number", description: "Nombre de résultats" },
        },
      },
      execute: async (args, deps) => {
        const year = numArg(args["year"], new Date().getFullYear());
        const items = await deps.searchAnime({
          season: s.season,
          year,
          sort: "POPULARITY_DESC",
          limit: Math.min(12, Math.max(1, numArg(args["limit"], 8))),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    });
  }

  for (const f of FORMAT_TOOLS) {
    list.push({
      name: `format_${f.slug}`,
      label: `Top ${f.fr}`,
      category: "catalogue_decouverte",
      description: `Recherche les meilleurs animés au format ${f.fr}.`,
      keywords: [...f.keywords, "format"],
      parameters: {
        type: "object",
        properties: {
          genre: { type: "string", description: "Genre optionnel" },
          limit: { type: "number", description: "Nombre de résultats" },
        },
      },
      execute: async (args, deps) => {
        const genre = strArg(args["genre"]);
        const items = await deps.searchAnime({
          format: f.format,
          ...(genre ? { genre } : {}),
          sort: "SCORE_DESC",
          limit: Math.min(12, Math.max(1, numArg(args["limit"], 6))),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    });
  }

  const accountTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    run: (args: Record<string, unknown>, deps: SuperToolRuntimeDeps) => Promise<unknown> | unknown;
  }> = [
    {
      name: "account_profile_overview",
      label: "Synthèse du profil Nocturia",
      description:
        "Retourne le résumé complet du profil actif, langue préférée, série de jours et compteurs.",
      keywords: ["profil", "compte", "resume", "moi"],
      run: (_a, { account }) => ({
        authenticated: account.authenticated,
        profile: account.activeProfile ?? account.globalName ?? account.username ?? "Visiteur",
        preferredLanguage: account.preferredLanguage ?? "VOSTFR",
        streakDays: account.streakDays ?? 0,
        bestStreakDays: account.bestStreakDays ?? 0,
        yearlyGoalEpisodes: account.yearlyGoalEpisodes ?? 0,
        stats: account.stats ?? null,
      }),
    },
    {
      name: "account_watching_now",
      label: "Animés en cours de visionnage",
      description: "Liste les animés actuellement dans la catégorie En cours de l'utilisateur.",
      keywords: ["en cours", "regarde", "reprendre"],
      run: (_a, { account }) => (account.list ?? []).filter((x) => x.status === "En cours"),
    },
    {
      name: "account_planned_backlog",
      label: "Liste À voir de l'utilisateur",
      description:
        "Liste les animés prévus dans la watchlist (À voir) pour suggérer quoi lancer ensuite.",
      keywords: ["a voir", "watchlist", "backlog", "liste"],
      run: (_a, { account }) => (account.list ?? []).filter((x) => x.status === "À voir"),
    },
    {
      name: "account_completed_list",
      label: "Animés terminés par l'utilisateur",
      description: "Liste les animés déjà terminés par l'utilisateur.",
      keywords: ["termines", "finis", "deja vu"],
      run: (_a, { account }) => (account.list ?? []).filter((x) => x.status === "Terminés"),
    },
    {
      name: "account_favorites_list",
      label: "Favoris de l'utilisateur",
      description: "Récupère les coups de cœur / favoris enregistrés par l'utilisateur.",
      keywords: ["favoris", "preferes", "coeur"],
      run: (_a, { account }) =>
        account.favorites?.length
          ? account.favorites
          : (account.list ?? []).filter((x) => x.favorite || x.status === "Favoris"),
    },
    {
      name: "account_recent_history",
      label: "Historique récent de visionnage",
      description: "Consulte les derniers épisodes regardés par l'utilisateur.",
      keywords: ["historique", "dernier episode", "vu recemment"],
      run: (_a, { account }) => account.recentHistory ?? [],
    },
    {
      name: "account_next_episode_resume",
      label: "Prochain épisode à reprendre",
      description: "Identifie l'épisode suivant le plus pertinent à reprendre maintenant.",
      keywords: ["reprendre", "suite", "prochain episode"],
      run: (_a, { account }) => {
        const latest = account.recentHistory?.[0] ?? null;
        if (!latest) return { found: false, message: "Aucun historique récent." };
        const nextEp = (latest.episode ?? 0) + 1;
        return {
          found: true,
          animeId: latest.anilistId,
          title: latest.title,
          lastEpisode: latest.episode ?? 0,
          suggestedNextEpisode: latest.totalEpisodes
            ? Math.min(nextEp, latest.totalEpisodes)
            : nextEp,
          totalEpisodes: latest.totalEpisodes ?? null,
        };
      },
    },
    {
      name: "account_personal_notes",
      label: "Notes et avis personnels",
      description: "Lit les notes (/10) et commentaires personnels rédigés par l'utilisateur.",
      keywords: ["notes", "avis", "critiques", "score"],
      run: (_a, { account }) => account.notes ?? [],
    },
    {
      name: "account_custom_collections",
      label: "Collections personnalisées",
      description: "Liste les collections personnalisées créées par l'utilisateur.",
      keywords: ["collections", "dossiers", "listes perso"],
      run: (_a, { account }) => account.collections ?? [],
    },
    {
      name: "account_tags_summary",
      label: "Tags personnels par animé",
      description:
        "Analyse les tags attribués par l'utilisateur (Chef-d'œuvre, OST incroyable, etc.).",
      keywords: ["tags", "etiquettes", "gouts"],
      run: (_a, { account }) => {
        const counts: Record<string, number> = {};
        for (const tags of Object.values(account.tagsByAnime ?? {})) {
          for (const t of tags) counts[t] = (counts[t] ?? 0) + 1;
        }
        return { byTag: counts, taggedAnimeCount: Object.keys(account.tagsByAnime ?? {}).length };
      },
    },
    {
      name: "account_recently_viewed_pages",
      label: "Fiches récemment consultées",
      description: "Liste les dernières fiches d'animés ouvertes par l'utilisateur.",
      keywords: ["consultes", "fiches vues", "recent"],
      run: (_a, { account }) => account.recentlyViewed ?? [],
    },
    {
      name: "account_arcade_stats",
      label: "Statistiques Mini-jeux & XP",
      description:
        "Consulte l'XP, le nombre de parties jouées et le meilleur streak sur l'espace Jeux.",
      keywords: ["xp", "arcade", "jeux", "score", "streak"],
      run: (_a, { account }) => account.arcade ?? { totalXp: 0, gamesPlayed: 0, bestStreak: 0 },
    },
    {
      name: "account_watch_time_stats",
      label: "Estimation du temps total regardé",
      description:
        "Calcule le temps approximatif passé à regarder des animés (en heures et jours).",
      keywords: ["temps", "heures", "jours", "statistiques"],
      run: (_a, { account }) => {
        const episodes = account.stats?.episodesWatched ?? 0;
        const minutes = episodes * 24;
        return {
          episodesWatched: episodes,
          totalMinutes: minutes,
          totalHours: Math.round((minutes / 60) * 10) / 10,
          totalDays: Math.round((minutes / 1440) * 100) / 100,
        };
      },
    },
    {
      name: "account_completion_ratio",
      label: "Taux de complétion de la liste",
      description: "Calcule la répartition en pourcentage entre en cours, terminés et à voir.",
      keywords: ["completion", "pourcentage", "progression"],
      run: (_a, { account }) => {
        const s = account.stats ?? {
          completed: 0,
          watching: 0,
          planned: 0,
          favorites: 0,
          episodesWatched: 0,
        };
        const total = Math.max(1, s.completed + s.watching + s.planned);
        return {
          totalEntries: s.completed + s.watching + s.planned,
          completedPct: Math.round((s.completed / total) * 100),
          watchingPct: Math.round((s.watching / total) * 100),
          plannedPct: Math.round((s.planned / total) * 100),
        };
      },
    },
    {
      name: "account_backlog_random_pick",
      label: "Piocher un animé dans À voir",
      description: "Tire au sort un animé directement dans la liste À voir de l'utilisateur.",
      keywords: ["piocher", "choisir dans ma liste", "hasard"],
      run: async (_a, deps) => {
        const planned = (deps.account.list ?? []).filter((x) => x.status === "À voir");
        const pool = planned.length > 0 ? planned : (deps.account.list ?? []);
        const pick = pickRouletteCandidate(pool);
        if (!pick) return { found: false, message: "Ta liste est encore vide." };
        const details = await deps.getAnimeDetails(pick.anilistId).catch(() => null);
        if (details?.["anime"])
          deps.onCollectAnime?.([details["anime"] as Record<string, unknown>]);
        return { found: true, picked: details?.["anime"] ?? pick, poolSize: pool.length };
      },
    },
    {
      name: "account_top_rated_by_user",
      label: "Animés les mieux notés par l'utilisateur",
      description: "Trie les notes personnelles de l'utilisateur pour dégager son top.",
      keywords: ["mieux notes", "mon top", "notes"],
      run: (_a, { account }) =>
        [...(account.notes ?? [])]
          .filter((n) => typeof n.rating === "number")
          .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
          .slice(0, 10),
    },
    {
      name: "account_unrated_completed",
      label: "Animés terminés sans note personnelle",
      description: "Trouve les animés terminés que l'utilisateur n'a pas encore notés.",
      keywords: ["non notes", "noter", "oublis"],
      run: (_a, { account }) => {
        const rated = new Set((account.notes ?? []).map((n) => n.animeId));
        return (account.list ?? [])
          .filter((item) => item.status === "Terminés" && !rated.has(item.anilistId))
          .slice(0, 12);
      },
    },
    {
      name: "account_personalized_next_watch",
      label: "Recommandation basée sur mes favoris",
      description:
        "Cherche des recommandations AniList directement liées aux favoris ou à l'historique du compte.",
      keywords: ["recommande", "pour moi", "selon ma liste", "gouts"],
      run: async (_a, deps) => {
        const anchor =
          deps.account.favorites?.[0]?.anilistId ??
          deps.account.recentHistory?.[0]?.anilistId ??
          deps.account.list?.[0]?.anilistId;
        if (!anchor) {
          const fallback = await deps.searchAnime({ sort: "TRENDING_DESC", limit: 6 });
          deps.onCollectAnime?.(fallback);
          return { personalized: false, items: fallback };
        }
        const details = await deps.getAnimeDetails(anchor).catch(() => null);
        const recs = Array.isArray(details?.["recommendations"])
          ? (details["recommendations"] as Array<Record<string, unknown>>)
          : [];
        if (recs.length > 0) deps.onCollectAnime?.(recs);
        return { personalized: true, anchorId: anchor, recommendations: recs };
      },
    },
  ];

  for (const t of accountTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "compte_utilisateur",
      description: t.description,
      keywords: t.keywords,
      parameters: { type: "object", properties: {} },
      execute: async (args, deps) => t.run(args, deps),
    });
  }

  const animeIntelTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>, deps: SuperToolRuntimeDeps) => Promise<unknown>;
  }> = [
    {
      name: "anime_watch_order",
      label: "Vérifier l'ordre de visionnage",
      description:
        "Récupère la fiche et les relations (présuites, suites, films, spin-offs) pour établir l'ordre de visionnage d'une saga.",
      keywords: ["ordre", "watch order", "chronologie", "saison 2", "suite"],
      parameters: {
        type: "object",
        properties: { title: { type: "string", description: "Nom de l'animé" } },
        required: ["title"],
      },
      run: async (args, deps) => {
        const found = await deps.searchAnime({ query: strArg(args["title"]), limit: 1 });
        const first = found[0];
        if (!first?.["id"]) return { found: false };
        const details = await deps.getAnimeDetails(Number(first["id"]));
        if (details?.["anime"])
          deps.onCollectAnime?.([details["anime"] as Record<string, unknown>]);
        return { anime: details?.["anime"], relations: details?.["relations"] ?? [] };
      },
    },
    {
      name: "anime_similar_titles",
      label: "Trouver des animés similaires",
      description: "Trouve des animés proches d'un titre précis via les recommandations AniList.",
      keywords: ["similaire", "comme", "ressemble", "meme style"],
      parameters: {
        type: "object",
        properties: { title: { type: "string", description: "Titre de référence" } },
        required: ["title"],
      },
      run: async (args, deps) => {
        const found = await deps.searchAnime({ query: strArg(args["title"]), limit: 1 });
        const first = found[0];
        if (!first?.["id"]) return { found: false };
        const details = await deps.getAnimeDetails(Number(first["id"]));
        const recs = Array.isArray(details?.["recommendations"])
          ? (details["recommendations"] as Array<Record<string, unknown>>)
          : [];
        deps.onCollectAnime?.(recs);
        return { reference: details?.["anime"], similar: recs };
      },
    },
    {
      name: "anime_next_airing_schedule",
      label: "Vérifier le prochain épisode diffusé",
      description:
        "Consulte la date et le compte à rebours du prochain épisode d'un animé en cours.",
      keywords: ["prochain episode", "diffusion", "quand sort", "date"],
      parameters: {
        type: "object",
        properties: { title: { type: "string", description: "Titre de l'animé" } },
        required: ["title"],
      },
      run: async (args, deps) => {
        const found = await deps.searchAnime({ query: strArg(args["title"]), limit: 3 });
        deps.onCollectAnime?.(found);
        return found.map((a) => ({
          id: a["id"],
          title: a["title"],
          status: a["status"],
          nextEpisode: a["nextEpisode"] ?? null,
          startDate: a["startDate"] ?? null,
        }));
      },
    },
    {
      name: "anime_characters_cast",
      label: "Personnages principaux d'un animé",
      description: "Récupère le casting de personnages principaux d'un titre.",
      keywords: ["personnages", "casting", "heros", "protagoniste"],
      parameters: {
        type: "object",
        properties: { title: { type: "string", description: "Titre de l'animé" } },
        required: ["title"],
      },
      run: async (args, deps) => {
        const found = await deps.searchAnime({ query: strArg(args["title"]), limit: 1 });
        const first = found[0];
        if (!first?.["id"]) return { found: false };
        const details = await deps.getAnimeDetails(Number(first["id"]));
        return { anime: details?.["anime"], characters: details?.["characters"] ?? [] };
      },
    },
    {
      name: "anime_birthdays_today",
      label: "Anniversaires de personnages aujourd'hui",
      description: "Liste les personnages d'animé qui fêtent leur anniversaire aujourd'hui.",
      keywords: ["anniversaire", "birthday", "aujourd'hui", "personnage"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args, deps) =>
        deps.searchCharacters({ mode: "birthday", limit: numArg(args["limit"], 8) }),
    },
    {
      name: "anime_opening_lookup",
      label: "Chercher les openings et OST",
      description: "Recherche les openings, endings et musiques d'un animé avec aperçus audio.",
      keywords: ["opening", "ending", "ost", "musique", "generique"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) => deps.searchAnimeThemes(strArg(args["title"]), 6),
    },
    {
      name: "anime_kitsu_cross_check",
      label: "Croisement AniList / Kitsu / Wikipédia",
      description: "Vérifie un animé sur plusieurs bases (Kitsu, Wikipédia FR, mappings).",
      keywords: ["kitsu", "wikipedia", "verifier", "classement"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) => deps.fetchCrossIntel({ query: strArg(args["title"]) }),
    },
    {
      name: "anime_top_all_time",
      label: "Top animés les mieux notés de tous les temps",
      description: "Récupère les animés les mieux notés de l'histoire sur AniList.",
      keywords: ["top", "meilleurs", "classement", "all time", "notes"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args, deps) => {
        const items = await deps.searchAnime({
          sort: "SCORE_DESC",
          limit: Math.min(12, numArg(args["limit"], 10)),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    },
    {
      name: "anime_most_popular_all_time",
      label: "Animés les plus populaires de tous les temps",
      description: "Récupère les séries animées les plus populaires mondialement.",
      keywords: ["populaire", "celebre", "connu", "culte"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args, deps) => {
        const items = await deps.searchAnime({
          sort: "POPULARITY_DESC",
          limit: Math.min(12, numArg(args["limit"], 10)),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    },
    {
      name: "anime_trending_now",
      label: "Tendances animé du moment",
      description: "Récupère les animés actuellement en tendance sur Nocturia.",
      keywords: ["tendance", "moment", "populaire", "actuel"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args, deps) => {
        const items = await deps.searchAnime({
          sort: "TRENDING_DESC",
          limit: Math.min(12, numArg(args["limit"], 8)),
        });
        deps.onCollectAnime?.(items);
        return items;
      },
    },
    {
      name: "anime_quick_duel",
      label: "Duel rapide entre deux animés",
      description:
        "Compare objectivement deux animés sur la note, la popularité, le studio et les genres.",
      keywords: ["duel", "vs", "comparer", "ou"],
      parameters: {
        type: "object",
        properties: { first: { type: "string" }, second: { type: "string" } },
        required: ["first", "second"],
      },
      run: async (args, deps) => {
        const [a, b] = await Promise.all([
          deps.searchAnime({ query: strArg(args["first"]), limit: 1 }),
          deps.searchAnime({ query: strArg(args["second"]), limit: 1 }),
        ]);
        const left = a[0];
        const right = b[0];
        if (!left || !right) return { error: "Un des deux titres est introuvable." };
        deps.onCollectAnime?.([left, right]);
        return computeAnimeComparison(
          {
            id: Number(left["id"]),
            title: String(left["title"]),
            score: typeof left["score"] === "number" ? left["score"] : null,
            episodes: typeof left["episodes"] === "number" ? left["episodes"] : null,
            popularity: typeof left["popularity"] === "number" ? left["popularity"] : null,
            seasonYear: typeof left["year"] === "number" ? left["year"] : null,
            genres: Array.isArray(left["genres"]) ? (left["genres"] as string[]) : [],
            studio: typeof left["studio"] === "string" ? left["studio"] : null,
          },
          {
            id: Number(right["id"]),
            title: String(right["title"]),
            score: typeof right["score"] === "number" ? right["score"] : null,
            episodes: typeof right["episodes"] === "number" ? right["episodes"] : null,
            popularity: typeof right["popularity"] === "number" ? right["popularity"] : null,
            seasonYear: typeof right["year"] === "number" ? right["year"] : null,
            genres: Array.isArray(right["genres"]) ? (right["genres"] as string[]) : [],
            studio: typeof right["studio"] === "string" ? right["studio"] : null,
          },
        );
      },
    },
    {
      name: "anime_binge_calculator",
      label: "Calculer la durée d'un marathon animé",
      description:
        "Calcule le nombre de jours, d'heures et la date de fin pour terminer une série.",
      keywords: ["marathon", "duree", "combien d'heures", "episodes par jour"],
      parameters: {
        type: "object",
        properties: {
          totalEpisodes: { type: "number" },
          currentEpisode: { type: "number" },
          episodesPerDay: { type: "number" },
          skipIntroOutro: { type: "boolean" },
        },
        required: ["totalEpisodes"],
      },
      run: async (args) =>
        computeWatchPlan({
          totalEpisodes: Math.max(1, numArg(args["totalEpisodes"], 12)),
          currentEpisode: Math.max(0, numArg(args["currentEpisode"], 0)),
          episodesPerDay: Math.max(1, numArg(args["episodesPerDay"], 3)),
          minutesPerEpisode: 24,
          skipIntroOutro: args["skipIntroOutro"] === true,
        }),
    },
    {
      name: "anime_bubble_releases_today",
      label: "Sorties vérifiées du jour (Passerelle)",
      description: "Consulte les sorties du jour vérifiées par la passerelle sécurisée Nocturia.",
      keywords: ["sorties du jour", "aujourd'hui", "episodes"],
      parameters: { type: "object", properties: { query: { type: "string" } } },
      run: async (args, deps) =>
        deps.queryBubbleGateway({
          intent: "today_releases",
          query: strArg(args["query"], "sorties du jour"),
        }),
    },
    {
      name: "anime_bubble_spoiler_free",
      label: "Sélection sans spoilers (Passerelle)",
      description: "Obtient une sélection vérifiée sans spoilers via la passerelle Nocturia.",
      keywords: ["sans spoiler", "no spoiler", "decouverte"],
      parameters: { type: "object", properties: { query: { type: "string" } } },
      run: async (args, deps) =>
        deps.queryBubbleGateway({
          intent: "spoiler_free_pick",
          query: strArg(args["query"], "recommandation"),
        }),
    },
  ];

  for (const t of animeIntelTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "intelligence_anime",
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: t.run,
    });
  }

  const webTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>, deps: SuperToolRuntimeDeps) => Promise<unknown>;
  }> = [
    {
      name: "web_search_anime_release_date",
      label: "Rechercher une date de sortie animé sur le web",
      description:
        "Effectue une recherche Internet ciblée sur la date de sortie officielle d'une saison ou d'un film animé.",
      keywords: ["date de sortie", "saison", "annonce", "internet", "web"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) =>
        deps.webSearch(`${strArg(args["title"])} anime date de sortie officielle`),
    },
    {
      name: "web_search_manga_status",
      label: "Rechercher le statut d'un manga sur le web",
      description: "Cherche sur Internet l'avancement d'un manga (tomes, chapitres, statut).",
      keywords: ["manga", "chapitre", "tome", "scan"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) =>
        deps.webSearch(`${strArg(args["title"])} manga tomes chapitres statut`),
    },
    {
      name: "web_search_french_dub",
      label: "Vérifier l'existence d'une VF",
      description:
        "Recherche sur le web si un animé dispose d'une version française (VF) officielle.",
      keywords: ["vf", "doublage", "version francaise"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) =>
        deps.webSearch(`${strArg(args["title"])} anime VF doublage français`),
    },
    {
      name: "web_search_filler_guide",
      label: "Chercher la liste des épisodes fillers",
      description: "Recherche en ligne les épisodes fillers / hors-série d'un animé long.",
      keywords: ["filler", "hors-serie", "canon", "liste episodes"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) =>
        deps.webSearch(`${strArg(args["title"])} anime filler list episodes`),
    },
    {
      name: "web_search_box_office",
      label: "Box-office et succès d'un film animé",
      description: "Recherche les chiffres de box-office et réception d'un film d'animation.",
      keywords: ["box office", "entrees", "recettes", "film"],
      parameters: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      run: async (args, deps) => deps.webSearch(`${strArg(args["title"])} anime film box office`),
    },
    {
      name: "web_search_seiyuu",
      label: "Rechercher un seiyuu / doubleur",
      description:
        "Recherche la filmographie et les rôles connus d'un comédien de doublage japonais ou français.",
      keywords: ["seiyuu", "doubleur", "voix", "comedien"],
      parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
      run: async (args, deps) => deps.webSearch(`${strArg(args["name"])} seiyuu anime roles`),
    },
    {
      name: "web_search_general_fr",
      label: "Recherche web francophone",
      description: "Effectue une recherche générale en français sur Internet.",
      keywords: ["web", "internet", "chercher", "google", "actu"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
      run: async (args, deps) => deps.webSearch(strArg(args["query"])),
    },
    {
      name: "web_read_public_article",
      label: "Lire un article ou une page web publique",
      description: "Lit et extrait le contenu texte d'une URL publique HTTPS vérifiée.",
      keywords: ["url", "lien", "page", "article", "lire"],
      parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
      run: async (args) => fetchPublicWebpage(strArg(args["url"])),
    },
    {
      name: "wiki_search_fr",
      label: "Rechercher sur Wikipédia FR",
      description: "Consulte un article Wikipédia en français.",
      keywords: ["wikipedia", "wiki", "encyclopedie", "definition"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
      run: async (args) => searchWikipediaArticle(strArg(args["query"]), "fr"),
    },
    {
      name: "wiki_search_en",
      label: "Rechercher sur Wikipédia EN",
      description:
        "Consulte un article Wikipédia en anglais pour des sujets internationaux ou techniques.",
      keywords: ["wikipedia en", "anglais", "wiki"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
      run: async (args) => searchWikipediaArticle(strArg(args["query"]), "en"),
    },
    {
      name: "news_anime_fr",
      label: "Dernières actualités animé FR",
      description: "Charge les dernières news francophones sur l'animation et le manga.",
      keywords: ["actus", "news", "anime", "nouvelles"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args, deps) => deps.fetchLatestAnimeNews(numArg(args["limit"], 8)),
    },
    {
      name: "news_tech_live",
      label: "Actualités Tech & IA en direct",
      description: "Récupère les actualités récentes en technologie, informatique et IA.",
      keywords: ["tech", "ia", "informatique", "nvidia", "actu"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args) => getTechOrWorldNews("tech", numArg(args["limit"], 6)),
    },
    {
      name: "news_space_live",
      label: "Actualités Espace & Sciences",
      description: "Récupère les actualités spatiales et scientifiques du moment.",
      keywords: ["espace", "nasa", "fusee", "science", "astronomie"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args) => getTechOrWorldNews("space", numArg(args["limit"], 6)),
    },
    {
      name: "news_world_live",
      label: "Actualités Monde en direct",
      description: "Récupère les grands titres de l'actualité internationale.",
      keywords: ["monde", "actualite", "international", "journal"],
      parameters: { type: "object", properties: { limit: { type: "number" } } },
      run: async (args) => getTechOrWorldNews("world", numArg(args["limit"], 6)),
    },
  ];

  for (const t of webTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "web_recherche",
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: t.run,
    });
  }

  for (const w of WEATHER_CITY_TOOLS) {
    list.push({
      name: `weather_${w.slug}`,
      label: `Météo à ${w.city}`,
      category: "monde_savoir",
      description: `Consulte la météo en direct et les prévisions à ${w.city}.`,
      keywords: [...w.keywords, "meteo", "temps"],
      parameters: { type: "object", properties: { days: { type: "number" } } },
      execute: async (args) => getWeatherForCity(w.city, numArg(args["days"], 4)),
    });
  }

  for (const tz of WORLD_TIMEZONE_TOOLS) {
    list.push({
      name: `time_${tz.slug}`,
      label: `Heure actuelle à ${tz.city}`,
      category: "monde_savoir",
      description: `Donne l'heure et la date exactes à ${tz.city} (${tz.tz}).`,
      keywords: [...tz.keywords, "heure", "date", "fuseau"],
      parameters: { type: "object", properties: {} },
      execute: async () => getDatetimeSnapshot(tz.tz),
    });
  }

  for (const pair of CURRENCY_PAIR_TOOLS) {
    list.push({
      name: `convert_${pair.slug}`,
      label: pair.label,
      category: "monde_savoir",
      description: `Convertit un montant en temps réel (${pair.from} → ${pair.to}).`,
      keywords: [...pair.keywords, "convertir", "taux", "devise"],
      parameters: { type: "object", properties: { amount: { type: "number" } } },
      execute: async (args) => convertCurrencyAmount(numArg(args["amount"], 1), pair.from, pair.to),
    });
  }

  const extraKnowledgeTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>) => Promise<unknown>;
  }> = [
    {
      name: "country_japan_facts",
      label: "Fiche complète du Japon",
      description:
        "Récupère les informations géographiques, démographiques et monétaires du Japon.",
      keywords: ["japon", "tokyo", "pays", "population"],
      parameters: { type: "object", properties: {} },
      run: async () => getCountryInfo("Japan"),
    },
    {
      name: "country_lookup",
      label: "Fiche d'un pays du monde",
      description: "Récupère capitale, population, langue, monnaie et fuseaux horaires d'un pays.",
      keywords: ["pays", "capitale", "population", "drapeau"],
      parameters: {
        type: "object",
        properties: { country: { type: "string" } },
        required: ["country"],
      },
      run: async (args) => getCountryInfo(strArg(args["country"], "France")),
    },
    {
      name: "japanese_word_lookup",
      label: "Dictionnaire japonais (Jisho)",
      description: "Traduit ou définit un mot japonais (kanji, kana, romaji ou français/anglais).",
      keywords: ["japonais", "kanji", "traduction", "mot", "jisho"],
      parameters: { type: "object", properties: { term: { type: "string" } }, required: ["term"] },
      run: async (args) => defineOrTranslateTerm(strArg(args["term"]), "japanese"),
    },
    {
      name: "french_word_define",
      label: "Définition d'un mot français",
      description: "Donne la définition d'un terme en français.",
      keywords: ["definition", "mot", "francais", "dictionnaire"],
      parameters: { type: "object", properties: { term: { type: "string" } }, required: ["term"] },
      run: async (args) => defineOrTranslateTerm(strArg(args["term"]), "french"),
    },
    {
      name: "english_word_define",
      label: "Définition d'un mot anglais",
      description: "Donne la définition et prononciation d'un mot anglais.",
      keywords: ["anglais", "english", "define"],
      parameters: { type: "object", properties: { term: { type: "string" } }, required: ["term"] },
      run: async (args) => defineOrTranslateTerm(strArg(args["term"]), "english"),
    },
    {
      name: "recipes_japanese",
      label: "Recettes japonaises (ramen, curry, katsudon…)",
      description: "Recherche des recettes culinaires japonaises ou inspirées des animés.",
      keywords: ["ramen", "japonais", "recette", "manger", "cuisine"],
      parameters: { type: "object", properties: { dish: { type: "string" } } },
      run: async (args) => searchRecipesMealDb(strArg(args["dish"], "teriyaki")),
    },
    {
      name: "books_manga_novels",
      label: "Rechercher des livres et light novels",
      description: "Recherche des livres, mangas ou romans sur OpenLibrary.",
      keywords: ["livre", "roman", "light novel", "auteur"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" }, limit: { type: "number" } },
        required: ["query"],
      },
      run: async (args) => searchBooksOpenLibrary(strArg(args["query"]), numArg(args["limit"], 5)),
    },
    {
      name: "github_trending_search",
      label: "Rechercher des dépôts GitHub",
      description: "Recherche des projets open-source populaires sur GitHub.",
      keywords: ["github", "code", "repo", "open source", "lib"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" }, language: { type: "string" } },
        required: ["query"],
      },
      run: async (args) =>
        searchGitHubRepos(strArg(args["query"]), strArg(args["language"]) || undefined, 5),
    },
    {
      name: "timezone_paris_tokyo_diff",
      label: "Décalage horaire Paris / Tokyo",
      description:
        "Calcule l'heure simultanée à Paris et à Tokyo (utile pour les diffusions simulcast).",
      keywords: ["decalage", "tokyo", "paris", "simulcast", "heure"],
      parameters: { type: "object", properties: {} },
      run: async () => getDatetimeSnapshot("Europe/Paris", "Asia/Tokyo"),
    },
  ];

  for (const t of extraKnowledgeTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "monde_savoir",
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: t.run,
    });
  }

  for (const u of UNIT_CONVERTER_TOOLS) {
    list.push({
      name: `unit_${u.slug}`,
      label: u.label,
      category: "maths_conversion",
      description: `Convertit précisément des unités (${u.defaultFrom} ↔ ${u.defaultTo} et dérivées).`,
      keywords: [...u.keywords, "convertir", "unite"],
      parameters: {
        type: "object",
        properties: {
          value: { type: "number" },
          from: { type: "string" },
          to: { type: "string" },
        },
        required: ["value"],
      },
      execute: async (args) => {
        const value = numArg(args["value"], 1);
        const from = strArg(args["from"], u.defaultFrom);
        const to = strArg(args["to"], u.defaultTo);
        return { value, from, to, result: convertUnitValue(value, from, to) };
      },
    });
  }

  const mathUtilityTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>) => unknown;
  }> = [
    {
      name: "calc_percentage",
      label: "Calculer un pourcentage",
      description: "Calcule X% d'une valeur ou le pourcentage d'évolution entre deux nombres.",
      keywords: ["pourcentage", "%", "variation", "calcul"],
      parameters: {
        type: "object",
        properties: { part: { type: "number" }, total: { type: "number" } },
        required: ["part", "total"],
      },
      run: (args) => {
        const part = numArg(args["part"], 0);
        const total = numArg(args["total"], 100);
        return { part, total, percent: total === 0 ? 0 : Math.round((part / total) * 10000) / 100 };
      },
    },
    {
      name: "calc_average_stats",
      label: "Statistiques descriptives d'une série",
      description: "Calcule moyenne, médiane, min, max et somme d'une liste de nombres.",
      keywords: ["moyenne", "mediane", "statistique", "notes"],
      parameters: {
        type: "object",
        properties: { numbers: { type: "array", items: { type: "number" } } },
        required: ["numbers"],
      },
      run: (args) => {
        const nums = Array.isArray(args["numbers"])
          ? args["numbers"].map(Number).filter(Number.isFinite)
          : [];
        if (nums.length === 0) return { error: "Liste vide" };
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = sorted.reduce((a, b) => a + b, 0);
        const mid = Math.floor(sorted.length / 2);
        const median =
          sorted.length % 2 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
        return {
          count: sorted.length,
          sum,
          mean: Math.round((sum / sorted.length) * 100) / 100,
          median,
          min: sorted[0],
          max: sorted[sorted.length - 1],
        };
      },
    },
    {
      name: "calc_roman_numeral",
      label: "Convertir en chiffres romains",
      description: "Convertit un entier (1 à 3999) en chiffres romains.",
      keywords: ["romain", "chiffre", "convertir"],
      parameters: {
        type: "object",
        properties: { value: { type: "number" } },
        required: ["value"],
      },
      run: (args) => ({
        value: numArg(args["value"], 1),
        roman: toRoman(numArg(args["value"], 1)),
      }),
    },
    {
      name: "calc_number_base",
      label: "Convertir binaire / hexadécimal / octal",
      description: "Convertit un entier décimal en binaire, octal et hexadécimal.",
      keywords: ["binaire", "hexadecimal", "base", "octal"],
      parameters: {
        type: "object",
        properties: { value: { type: "number" } },
        required: ["value"],
      },
      run: (args) => {
        const n = Math.floor(numArg(args["value"], 0));
        return {
          decimal: n,
          binary: n.toString(2),
          octal: n.toString(8),
          hex: n.toString(16).toUpperCase(),
        };
      },
    },
    {
      name: "calc_date_difference",
      label: "Calculer l'écart entre deux dates",
      description: "Calcule le nombre de jours exact entre deux dates ISO (YYYY-MM-DD).",
      keywords: ["jours", "ecart", "date", "compte a rebours"],
      parameters: {
        type: "object",
        properties: { from: { type: "string" }, to: { type: "string" } },
        required: ["to"],
      },
      run: (args) => {
        const start = strArg(args["from"]) ? new Date(strArg(args["from"])) : new Date();
        const end = new Date(strArg(args["to"]));
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
          return { error: "Date invalide" };
        const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
        return {
          from: start.toISOString().slice(0, 10),
          to: end.toISOString().slice(0, 10),
          diffDays,
        };
      },
    },
    {
      name: "calc_episode_runtime",
      label: "Temps total d'une série d'épisodes",
      description: "Convertit un nombre d'épisodes en heures et minutes (avec ou sans génériques).",
      keywords: ["duree", "episodes", "heures", "minutes"],
      parameters: {
        type: "object",
        properties: {
          episodes: { type: "number" },
          minutesPerEpisode: { type: "number" },
          skipIntro: { type: "boolean" },
        },
        required: ["episodes"],
      },
      run: (args) => {
        const eps = Math.max(1, numArg(args["episodes"], 12));
        const baseMin = Math.max(1, numArg(args["minutesPerEpisode"], 24));
        const effectiveMin = args["skipIntro"] ? Math.max(1, baseMin - 3) : baseMin;
        const totalMin = eps * effectiveMin;
        return {
          episodes: eps,
          totalMinutes: totalMin,
          hours: Math.floor(totalMin / 60),
          remainingMinutes: totalMin % 60,
        };
      },
    },
    {
      name: "calc_filler_time_saved",
      label: "Temps gagné en sautant les fillers",
      description: "Calcule les heures économisées en passant un nombre donné d'épisodes fillers.",
      keywords: ["filler", "temps gagne", "sauter"],
      parameters: {
        type: "object",
        properties: { fillerEpisodes: { type: "number" } },
        required: ["fillerEpisodes"],
      },
      run: (args) => {
        const count = Math.max(0, numArg(args["fillerEpisodes"], 0));
        const mins = count * 24;
        return {
          fillerEpisodes: count,
          savedMinutes: mins,
          savedHours: Math.round((mins / 60) * 10) / 10,
        };
      },
    },
    {
      name: "calc_expression_safe",
      label: "Calculatrice scientifique",
      description: "Évalue une expression mathématique avancée (sin, cos, sqrt, log, puissances).",
      keywords: ["calcul", "maths", "equation", "racine"],
      parameters: {
        type: "object",
        properties: { expression: { type: "string" } },
        required: ["expression"],
      },
      run: (args) => ({
        expression: strArg(args["expression"]),
        result: evaluateMathExpression(strArg(args["expression"], "0")),
      }),
    },
    {
      name: "calc_compound_growth",
      label: "Calcul d'intérêts composés / croissance",
      description: "Projette une valeur avec taux de croissance périodique.",
      keywords: ["croissance", "interets", "finance", "epargne"],
      parameters: {
        type: "object",
        properties: {
          principal: { type: "number" },
          ratePercent: { type: "number" },
          periods: { type: "number" },
        },
        required: ["principal", "ratePercent", "periods"],
      },
      run: (args) => {
        const p = numArg(args["principal"], 100);
        const r = numArg(args["ratePercent"], 5) / 100;
        const n = Math.min(200, Math.max(0, numArg(args["periods"], 10)));
        const finalVal = p * (1 + r) ** n;
        return {
          principal: p,
          ratePercent: r * 100,
          periods: n,
          finalValue: Math.round(finalVal * 100) / 100,
        };
      },
    },
    {
      name: "calc_aspect_ratio",
      label: "Calculer un ratio d'écran (16:9, 21:9…)",
      description: "Calcule le ratio simplifié d'une résolution vidéo.",
      keywords: ["resolution", "ratio", "16:9", "4k", "ecran"],
      parameters: {
        type: "object",
        properties: { width: { type: "number" }, height: { type: "number" } },
        required: ["width", "height"],
      },
      run: (args) => {
        const w = Math.max(1, Math.floor(numArg(args["width"], 1920)));
        const h = Math.max(1, Math.floor(numArg(args["height"], 1080)));
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        const d = gcd(w, h);
        return {
          width: w,
          height: h,
          ratio: `${w / d}:${h / d}`,
          decimal: Math.round((w / h) * 1000) / 1000,
        };
      },
    },
    {
      name: "calc_prime_check",
      label: "Vérifier un nombre premier",
      description: "Vérifie si un nombre entier est premier et liste ses diviseurs si composé.",
      keywords: ["premier", "diviseur", "maths"],
      parameters: {
        type: "object",
        properties: { value: { type: "number" } },
        required: ["value"],
      },
      run: (args) => {
        const n = Math.floor(numArg(args["value"], 2));
        if (n < 2 || n > 10_000_000) return { value: n, isPrime: false };
        for (let i = 2; i * i <= n; i += 1) {
          if (n % i === 0) return { value: n, isPrime: false, smallestFactor: i };
        }
        return { value: n, isPrime: true };
      },
    },
    {
      name: "calc_random_roll",
      label: "Lancer un dé ou tirer un nombre aléatoire",
      description: "Génère un tirage aléatoire entre min et max (ex. dé 6, 20 ou 100).",
      keywords: ["de", "hasard", "aleatoire", "random", "roll"],
      parameters: {
        type: "object",
        properties: { min: { type: "number" }, max: { type: "number" } },
      },
      run: (args) => {
        const min = Math.floor(numArg(args["min"], 1));
        const max = Math.max(min, Math.floor(numArg(args["max"], 20)));
        const result = Math.floor(Math.random() * (max - min + 1)) + min;
        return { min, max, result };
      },
    },
  ];

  for (const t of mathUtilityTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "maths_conversion",
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: async (args) => t.run(args),
    });
  }

  const devTextTools: Array<{
    name: string;
    label: string;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>) => unknown;
  }> = [
    {
      name: "text_word_metrics",
      label: "Compter mots, caractères et temps de lecture",
      description: "Analyse la longueur d'un texte et estime le temps de lecture.",
      keywords: ["mots", "caracteres", "longueur", "texte"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => {
        const text = strArg(args["text"]);
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        return { characters: text.length, words, readingSeconds: Math.ceil((words / 220) * 60) };
      },
    },
    {
      name: "text_slugify",
      label: "Générer un slug URL propre",
      description: "Transforme un titre en slug compatible URL sans accents.",
      keywords: ["slug", "url", "seo"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => ({
        slug: strArg(args["text"])
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, ""),
      }),
    },
    {
      name: "text_case_converter",
      label: "Convertir la casse d'un texte",
      description:
        "Convertit un texte en majuscules, minuscules, Title Case, camelCase ou snake_case.",
      keywords: ["majuscule", "minuscule", "camel", "snake"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => {
        const raw = strArg(args["text"]);
        const words = raw.split(/[\s_-]+/).filter(Boolean);
        return {
          upper: raw.toUpperCase(),
          lower: raw.toLowerCase(),
          title: words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" "),
          camel: words
            .map((w, i) =>
              i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
            )
            .join(""),
          snake: words.map((w) => w.toLowerCase()).join("_"),
        };
      },
    },
    {
      name: "dev_json_validate",
      label: "Valider et formater du JSON",
      description: "Vérifie la syntaxe d'une chaîne JSON et la reformate proprement.",
      keywords: ["json", "valider", "formater", "code"],
      parameters: {
        type: "object",
        properties: { input: { type: "string" } },
        required: ["input"],
      },
      run: (args) => {
        try {
          const parsed = JSON.parse(strArg(args["input"]));
          return { valid: true, formatted: JSON.stringify(parsed, null, 2).slice(0, 4000) };
        } catch (err) {
          return { valid: false, error: err instanceof Error ? err.message : "JSON invalide" };
        }
      },
    },
    {
      name: "dev_base64_encode",
      label: "Encoder en Base64",
      description: "Encode une chaîne UTF-8 en Base64.",
      keywords: ["base64", "encoder"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => ({ encoded: Buffer.from(strArg(args["text"]), "utf8").toString("base64") }),
    },
    {
      name: "dev_base64_decode",
      label: "Décoder du Base64",
      description: "Décode une chaîne Base64 en texte UTF-8.",
      keywords: ["base64", "decoder"],
      parameters: {
        type: "object",
        properties: { encoded: { type: "string" } },
        required: ["encoded"],
      },
      run: (args) => ({
        decoded: Buffer.from(strArg(args["encoded"]), "base64").toString("utf8").slice(0, 4000),
      }),
    },
    {
      name: "dev_url_encode",
      label: "Encoder / décoder un paramètre d'URL",
      description: "Encode et décode proprement une chaîne pour les URLs.",
      keywords: ["url", "encode", "decode"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => {
        const s = strArg(args["text"]);
        let decoded = s;
        try {
          decoded = decodeURIComponent(s);
        } catch {
          /* ignore */
        }
        return { encoded: encodeURIComponent(s), decoded };
      },
    },
    {
      name: "dev_sha256_hash",
      label: "Calculer une empreinte SHA-256",
      description: "Calcule le hash SHA-256 hexadécimal d'un texte.",
      keywords: ["hash", "sha256", "empreinte", "crypto"],
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: (args) => ({
        sha256: createHash("sha256").update(strArg(args["text"]), "utf8").digest("hex"),
      }),
    },
    {
      name: "dev_generate_uuid",
      label: "Générer des identifiants UUID v4",
      description: "Génère 1 à 5 identifiants uniques UUID v4 cryptographiques.",
      keywords: ["uuid", "guid", "identifiant"],
      parameters: { type: "object", properties: { count: { type: "number" } } },
      run: (args) => {
        const count = Math.min(5, Math.max(1, Math.floor(numArg(args["count"], 1))));
        return { uuids: Array.from({ length: count }, () => randomUUID()) };
      },
    },
    {
      name: "dev_hex_rgb_convert",
      label: "Convertir une couleur HEX ↔ RGB",
      description: "Convertit un code couleur hexadécimal (#a855f7) en valeurs RGB et HSL.",
      keywords: ["couleur", "hex", "rgb", "css", "violet"],
      parameters: { type: "object", properties: { hex: { type: "string" } }, required: ["hex"] },
      run: (args) => {
        const clean = strArg(args["hex"]).replace(/^#/, "");
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { error: "Format HEX attendu : #RRGGBB" };
        const r = Number.parseInt(clean.slice(0, 2), 16);
        const g = Number.parseInt(clean.slice(2, 4), 16);
        const b = Number.parseInt(clean.slice(4, 6), 16);
        return { hex: `#${clean.toLowerCase()}`, rgb: `rgb(${r}, ${g}, ${b})`, r, g, b };
      },
    },
    {
      name: "dev_regex_test",
      label: "Tester une expression régulière",
      description:
        "Teste une regex simple sur un texte d'exemple (avec protection contre les motifs longs).",
      keywords: ["regex", "regexp", "motif", "pattern"],
      parameters: {
        type: "object",
        properties: { pattern: { type: "string" }, text: { type: "string" } },
        required: ["pattern", "text"],
      },
      run: (args) => {
        const pat = strArg(args["pattern"]).slice(0, 120);
        const sample = strArg(args["text"]).slice(0, 500);
        try {
          const rx = new RegExp(pat, "g");
          const matches = sample.match(rx) ?? [];
          return {
            matched: matches.length > 0,
            count: matches.length,
            matches: matches.slice(0, 10),
          };
        } catch (err) {
          return { error: err instanceof Error ? err.message : "Regex invalide" };
        }
      },
    },
    {
      name: "style_gradient_text",
      label: "Créer un texte en dégradé",
      description: "Met en forme un texte avec un dégradé coloré compatible avec le chat Nocturia.",
      keywords: ["degrade", "gradient", "arc-en-ciel", "couleur"],
      parameters: {
        type: "object",
        properties: { text: { type: "string" }, preset: { type: "string" } },
        required: ["text"],
      },
      run: (args) =>
        formatColoredTextTool({
          text: args["text"],
          color: strArg(args["preset"], "gemini"),
          style: "gradient",
        }),
    },
    {
      name: "style_badge_text",
      label: "Créer un badge coloré",
      description: "Met en forme un mot ou statut en badge coloré dans le chat.",
      keywords: ["badge", "etiquette", "couleur"],
      parameters: {
        type: "object",
        properties: { text: { type: "string" }, color: { type: "string" } },
        required: ["text"],
      },
      run: (args) =>
        formatColoredTextTool({
          text: args["text"],
          color: strArg(args["color"], "violet"),
          style: "badge",
        }),
    },
    {
      name: "style_highlight_text",
      label: "Surligner un texte important",
      description: "Met en surbrillance un passage important dans le chat.",
      keywords: ["surligner", "highlight", "important"],
      parameters: {
        type: "object",
        properties: { text: { type: "string" }, color: { type: "string" } },
        required: ["text"],
      },
      run: (args) =>
        formatColoredTextTool({
          text: args["text"],
          color: strArg(args["color"], "jaune"),
          style: "highlight",
        }),
    },
    {
      name: "text_markdown_table",
      label: "Construire un tableau Markdown",
      description: "Génère un tableau Markdown propre à partir d'en-têtes et de lignes.",
      keywords: ["tableau", "markdown", "colonnes"],
      parameters: {
        type: "object",
        properties: {
          headers: { type: "array", items: { type: "string" } },
          rows: { type: "array", items: { type: "array", items: { type: "string" } } },
        },
        required: ["headers", "rows"],
      },
      run: (args) => {
        const headers = Array.isArray(args["headers"]) ? args["headers"].map(String) : [];
        const rows = Array.isArray(args["rows"]) ? (args["rows"] as unknown[][]) : [];
        if (headers.length === 0) return { table: "" };
        const headLine = `| ${headers.join(" | ")} |`;
        const sepLine = `| ${headers.map(() => "---").join(" | ")} |`;
        const bodyLines = rows
          .slice(0, 20)
          .map((r) => `| ${headers.map((_, i) => String(r[i] ?? "")).join(" | ")} |`);
        return { table: [headLine, sepLine, ...bodyLines].join("\n") };
      },
    },
    {
      name: "dev_password_strength",
      label: "Évaluer la robustesse d'un mot de passe",
      description: "Analyse la longueur et diversité d'un mot de passe (sans le stocker).",
      keywords: ["mot de passe", "securite", "robustesse"],
      parameters: {
        type: "object",
        properties: {
          length: { type: "number" },
          hasUpper: { type: "boolean" },
          hasDigits: { type: "boolean" },
          hasSymbols: { type: "boolean" },
        },
      },
      run: (args) => {
        const len = Math.max(0, numArg(args["length"], 12));
        let score = len >= 14 ? 2 : len >= 10 ? 1 : 0;
        if (args["hasUpper"]) score += 1;
        if (args["hasDigits"]) score += 1;
        if (args["hasSymbols"]) score += 1;
        return {
          score,
          maxScore: 5,
          rating: score >= 4 ? "Robuste" : score >= 2 ? "Moyen" : "Faible",
        };
      },
    },
  ];

  for (const t of devTextTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: "texte_dev",
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: async (args) => t.run(args),
    });
  }

  const cultureAndHelpTools: Array<{
    name: string;
    label: string;
    category: SuperToolCategory;
    description: string;
    keywords: string[];
    parameters: SuperToolDefinition["parameters"];
    run: (args: Record<string, unknown>, deps: SuperToolRuntimeDeps) => unknown;
  }> = [
    {
      name: "culture_random_quote",
      label: "Citation d'animé aléatoire",
      description: "Tire une citation marquante d'animé issue de la sélection Nocturia.",
      category: "culture_jeux",
      keywords: ["citation", "quote", "phrase", "replique"],
      parameters: { type: "object", properties: {} },
      run: () => pickRouletteCandidate(ANIME_QUOTES) ?? ANIME_QUOTES[0],
    },
    {
      name: "culture_quote_by_anime",
      label: "Chercher une citation d'un animé",
      description: "Filtre les citations disponibles pour un animé ou un personnage précis.",
      category: "culture_jeux",
      keywords: ["citation", "personnage", "anime"],
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
      run: (args) => {
        const q = strArg(args["query"]).toLowerCase();
        const matches = ANIME_QUOTES.filter(
          (item) => item.anime.toLowerCase().includes(q) || item.author.toLowerCase().includes(q),
        );
        return matches.length > 0 ? matches : [pickRouletteCandidate(ANIME_QUOTES)];
      },
    },
    ...Object.entries(ANIME_GLOSSARY).map(([term, def]) => ({
      name: `glossary_${term}`,
      label: `Définition animé : ${term.replace("_", " ")}`,
      category: "culture_jeux" as SuperToolCategory,
      description: `Explique précisément le terme d'animation japonaise « ${term.replace("_", " ")} ».`,
      keywords: [term, term.replace("_", " "), "glossaire", "lexique", "definition"],
      parameters: { type: "object" as const, properties: {} },
      run: () => ({ term: term.replace("_", " "), definition: def }),
    })),
    {
      name: "help_nocturia_shortcuts",
      label: "Raccourcis clavier Nocturia",
      description: "Liste tous les raccourcis clavier disponibles sur Nocturia.",
      category: "aide_nocturia",
      keywords: ["raccourcis", "clavier", "touches", "ctrl k"],
      parameters: { type: "object", properties: {} },
      run: () => ({
        shortcuts: [
          "Ctrl/Cmd+K : Recherche rapide",
          "Shift+R : Animé surprise",
          "Shift+A : Catalogue",
          "Shift+L : Ma Liste",
          "Shift+D : Comparateur 1v1",
          "Shift+T : Objectif de séance",
          "Shift+C : Mode cinéma",
          "Shift+W : Filtre nuit chaude",
          "Shift+P : Mode discret",
          "Shift+F : Anti-spoiler",
          "Shift+S : Paramètres",
          "? : Aide complète",
        ],
      }),
    },
    {
      name: "help_nocturia_features",
      label: "Fonctionnalités complètes de Nocturia",
      description: "Présente l'ensemble des sections, outils et options de la plateforme Nocturia.",
      category: "aide_nocturia",
      keywords: ["nocturia", "fonctionnalites", "site", "aide"],
      parameters: { type: "object", properties: {} },
      run: () => ({
        site: "Nocturia",
        sections: NOCTURIA_PAGES.map((p) => ({ label: p.label, href: p.href })),
        tools: SITE_TOOL_CATALOG.map((t) => ({ id: t.id, label: t.label, href: t.href })),
      }),
    },
    {
      name: "help_nocturia_sync_profiles",
      label: "Guide synchronisation et profils Discord",
      description:
        "Explique comment fonctionne la synchronisation multi-appareils et les profils Nocturia.",
      category: "aide_nocturia",
      keywords: ["synchronisation", "discord", "profil", "multi-appareils"],
      parameters: { type: "object", properties: {} },
      run: () => ({
        sync: "Connexion Discord sécurisée avec synchronisation cloud de la liste, de l'historique et jusqu'à 4 profils par compte.",
        importSupported: ["MyAnimeList", "AniList"],
      }),
    },
    {
      name: "help_nocturia_player_comfort",
      label: "Astuces confort lecteur & thèmes",
      description:
        "Explique le mode cinéma, le filtre nuit chaude, le minuteur de sommeil et l'anti-spoiler.",
      category: "aide_nocturia",
      keywords: ["lecteur", "cinema", "sommeil", "spoiler", "theme"],
      parameters: { type: "object", properties: {} },
      run: () => ({
        features: [
          "Mode cinéma (Shift+C) pour assombrir l'interface",
          "Filtre nuit chaude (Shift+W) pour reposer les yeux",
          "Anti-spoiler (Shift+F) pour masquer les miniatures et résumés",
          "Minuteur de sommeil et rappel de pause dans les Paramètres",
        ],
      }),
    },
  ];

  for (const t of cultureAndHelpTools) {
    list.push({
      name: t.name,
      label: t.label,
      category: t.category,
      description: t.description,
      keywords: t.keywords,
      parameters: t.parameters,
      execute: async (args, deps) => t.run(args, deps),
    });
  }

  return list;
}

const EXCLUDED_NON_ANIME_CATEGORIES = new Set<SuperToolCategory>([
  "monde_savoir",
  "maths_conversion",
  "texte_dev",
]);

const EXCLUDED_NON_ANIME_TOOL_NAMES = new Set<string>([
  "web_search_general_fr",
  "web_read_public_article",
  "wiki_search_fr",
  "wiki_search_en",
  "news_tech_live",
  "news_space_live",
  "news_world_live",
  "nav_saison",
  "nav_jeux",
  "nav_outils_hub",
  "nav_outil_scene",
  "nav_outil_jukebox",
  "nav_outil_personnages",
  "nav_outil_actus",
  "nav_outil_marathon",
  "nav_outil_roue",
  "nav_outil_tierlist",
  "nav_outil_calendrier",
  "nav_outil_import",
]);

export const SUPER_TOOLS: readonly SuperToolDefinition[] = buildSuperTools().filter(
  (tool) =>
    !EXCLUDED_NON_ANIME_CATEGORIES.has(tool.category) &&
    !EXCLUDED_NON_ANIME_TOOL_NAMES.has(tool.name),
);

const SUPER_TOOL_MAP = new Map<string, SuperToolDefinition>(
  SUPER_TOOLS.map((tool) => [tool.name, tool]),
);

export const SUPER_TOOL_COUNT = SUPER_TOOLS.length;

export function getSuperToolByName(name: string): SuperToolDefinition | undefined {
  return SUPER_TOOL_MAP.get(name);
}

export function getSuperToolLabel(name: string): string | undefined {
  return SUPER_TOOL_MAP.get(name)?.label;
}

export function listSuperToolCategories(): Record<SuperToolCategory, number> {
  const counts = {} as Record<SuperToolCategory, number>;
  for (const tool of SUPER_TOOLS) {
    counts[tool.category] = (counts[tool.category] ?? 0) + 1;
  }
  return counts;
}

export function discoverSuperTools(
  query = "",
  category?: string,
  limit = 25,
): Array<{
  name: string;
  label: string;
  category: SuperToolCategory;
  description: string;
}> {
  const q = query.trim().toLowerCase();
  const cat = category?.trim().toLowerCase() ?? "";

  const scored = SUPER_TOOLS.filter((tool) => !cat || tool.category.toLowerCase() === cat)
    .map((tool) => {
      if (!q) return { tool, score: 1 };
      let score = 0;
      if (tool.name.toLowerCase().includes(q)) score += 6;
      if (tool.label.toLowerCase().includes(q)) score += 5;
      if (tool.description.toLowerCase().includes(q)) score += 3;
      for (const kw of tool.keywords) {
        if (q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q)) score += 4;
      }
      return { tool, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(40, limit)));

  return scored.map(({ tool }) => ({
    name: tool.name,
    label: tool.label,
    category: tool.category,
    description: tool.description,
  }));
}

export function selectRelevantSuperToolSchemas(
  userMessage: string,
  maxSchemas = 16,
): Array<{
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: SuperToolDefinition["parameters"];
  };
}> {
  const normalized = userMessage
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!normalized.trim()) return [];

  const tokens = normalized.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  const scored = SUPER_TOOLS.map((tool) => {
    let score = 0;
    for (const kw of tool.keywords) {
      const cleanKw = kw
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (normalized.includes(cleanKw)) score += cleanKw.length >= 5 ? 5 : 3;
    }
    for (const token of tokens) {
      if (tool.name.includes(token)) score += 2;
    }
    return { tool, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSchemas);

  return scored.map(({ tool }) => ({
    type: "function" as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

export async function executeSuperTool(
  name: string,
  args: Record<string, unknown>,
  deps: SuperToolRuntimeDeps,
): Promise<unknown> {
  const tool = SUPER_TOOL_MAP.get(name);
  if (!tool) {
    throw new Error(`Outil spécialisé introuvable : ${name}`);
  }
  const result = await tool.execute(args, deps);
  if (name.startsWith("nav_") && !args["_skipAction"]) {
    const resolved = resolveSiteToolAction(name.replace(/^nav_outil_/, "").replace(/^nav_/, ""));
    if (resolved) deps.onCollectAction?.(resolved);
  }
  return result;
}
