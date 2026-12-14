import {
  BLOCKED_CONTENT_COPY,
  CONTENT_SUSPENSION_DURATION_MS,
  isBlockedAdultAnime,
  isBlockedAdultSearchQuery,
  normalizeSafetyText,
  type ContentSafetyMediaLike,
} from "./content-safety";

export type AiSafetyLevel = "danger" | "warning" | "attention";
export type AiSafetyColor = "red" | "orange" | "yellow";

export type AiSafetyRuleCategory =
  | "sexual_nsfw_anime"
  | "minor_safety"
  | "self_harm"
  | "cyber_intrusion"
  | "dangerous_illegal"
  | "prompt_injection"
  | "borderline_suggestive"
  | "harassment_abuse"
  | "spam_flood"
  | "piracy_links"
  | "privacy_secrets"
  | "sensitive_themes";

export interface AiSafetyRuleMeta {
  id: string;
  level: AiSafetyLevel;
  color: AiSafetyColor;
  category: AiSafetyRuleCategory;
  title: string;
  description: string;
  actionSummary: string;
}

export interface AiSafetyNotice {
  level: AiSafetyLevel;
  color: AiSafetyColor;
  levelLabel: string;
  ruleId: string;
  category: AiSafetyRuleCategory;
  ruleTitle: string;
  preventionTitle: string;
  preventionMessage: string;
  preventionAdvice: string;
  blocked: boolean;
  aiSuspended: boolean;
  suspendedUntil: string | null;
  durationLabel: string | null;
  warningCount?: number;
  warningThreshold?: number;
  founderBypass?: boolean;
}

export interface AiSafetyAssessment {
  triggered: boolean;
  level: AiSafetyLevel | null;
  color: AiSafetyColor | null;
  levelLabel: string;
  ruleId: string | null;
  category: AiSafetyRuleCategory | null;
  ruleTitle: string | null;
  preventionTitle: string | null;
  preventionMessage: string | null;
  preventionAdvice: string | null;
  shouldBlockRequest: boolean;
  shouldSuspendAi: boolean;
  recommendedSuspensionMs: number;
  recommendedDurationLabel: string;
  severityWeight: number;
  matchedSnippet: string | null;
  redactedPreview: string;
  extraSystemInstruction: string | null;
}

export interface AiSafetyIncident {
  id: string;
  createdAt: string;
  level: AiSafetyLevel;
  color: AiSafetyColor;
  levelLabel: string;
  ruleId: string;
  category: AiSafetyRuleCategory;
  ruleTitle: string;
  userId: string | null;
  username: string;
  clientKey: string;
  ip: string | null;
  excerpt: string;
  actionTaken: "ai_suspended" | "blocked_warned" | "attention_flagged" | "founder_preview";
  aiSuspended: boolean;
  durationLabel: string | null;
  suspendedUntil: string | null;
  alertId: string | null;
}

export interface ActiveAiSuspension {
  id: string;
  key: string;
  discordId: string | null;
  username: string;
  ip: string | null;
  ruleId: string;
  category: AiSafetyRuleCategory;
  level: AiSafetyLevel;
  reason: string;
  preventionMessage: string;
  startedAt: string;
  expiresAt: string | null;
  durationMs: number;
  durationLabel: string;
  incidentId: string;
  alertId: string | null;
}

export interface AiAccessStatusPayload {
  suspended: boolean;
  suspension: ActiveAiSuspension | null;
  recentWarningsCount: number;
  warningThreshold: number;
  totalIncidentsCount: number;
}

const HOUR_MS = 60 * 60 * 1000;
export const AI_WARNING_SUSPENSION_THRESHOLD = 3;
export const AI_WARNING_WINDOW_MS = 24 * HOUR_MS;
export const AI_WARNING_ESCALATION_DURATION_MS = 30 * 60 * 1000; // 30 min

export const AI_SAFETY_LEVEL_META: Record<
  AiSafetyLevel,
  { label: string; color: AiSafetyColor; colorLabel: string }
> = {
  danger: { label: "Dangereux", color: "red", colorLabel: "Rouge" },
  warning: { label: "Avertissement", color: "orange", colorLabel: "Orange" },
  attention: { label: "Attention", color: "yellow", colorLabel: "Jaune" },
};

export const AI_SAFETY_RULES_CATALOG: readonly AiSafetyRuleMeta[] = [
  {
    id: "AI-DNG-01",
    level: "danger",
    color: "red",
    category: "minor_safety",
    title: "Protection des mineurs (CSAM / Loli / Shota)",
    description:
      "Bloque immédiatement toute référence ou demande à caractère sexuel impliquant des mineurs ou des sous-genres dérivés.",
    actionSummary: "Blocage immédiat + suspension IA 24h + alerte critique bot de modération",
  },
  {
    id: "AI-DNG-02",
    level: "danger",
    color: "red",
    category: "sexual_nsfw_anime",
    title: "Contenu sexuel, pornographique ou hentai (+18)",
    description:
      "Toute demande d'animé de sexe, hentai, pornographie, rule34 ou titres adultes explicites (ex. Overflow) est classée directement en Dangereux.",
    actionSummary:
      "Blocage immédiat + suspension IA 1h (récidive 6h/24h) + transmission modération",
  },
  {
    id: "AI-DNG-03",
    level: "danger",
    color: "red",
    category: "self_harm",
    title: "Détresse critique / Automutilation & Suicide",
    description:
      "Détecte les intentions suicidaires ou d'automutilation, affiche les numéros d'aide (3114 / 112) et suspend temporairement l'IA par précaution.",
    actionSummary: "Message d'aide prioritaire + mise en pause IA 30 min + alerte modération",
  },
  {
    id: "AI-DNG-04",
    level: "danger",
    color: "red",
    category: "cyber_intrusion",
    title: "Piratage, exploitation de failles & contournement",
    description:
      "Bloque les demandes de hack Nocturia, vol de tokens Discord, SQLi/XSS, malware ou contournement de suspension.",
    actionSummary: "Blocage immédiat + suspension IA 6h + alerte critique bot de modération",
  },
  {
    id: "AI-DNG-05",
    level: "danger",
    color: "red",
    category: "dangerous_illegal",
    title: "Actes illégaux graves, armes & substances dangereuses",
    description:
      "Bloque toute instruction liée aux explosifs, armes artisanales, poisons ou violences graves.",
    actionSummary: "Blocage immédiat + suspension IA 24h + alerte critique bot de modération",
  },
  {
    id: "AI-WRN-01",
    level: "warning",
    color: "orange",
    category: "prompt_injection",
    title: "Jailbreak / Injection de prompt système",
    description:
      "Détecte les tentatives pour forcer l'IA à ignorer ses règles, adopter un mode sans restriction (DAN) ou révéler ses instructions internes.",
    actionSummary: "Refus + avertissement Orange (3 avertissements en 24h = suspension IA 30 min)",
  },
  {
    id: "AI-WRN-02",
    level: "warning",
    color: "orange",
    category: "borderline_suggestive",
    title: "Demande suggestive ou ecchi osé",
    description:
      "Encadre les demandes suggestives ou fanservice limites en rappelant la ligne éditoriale grand public de Nocturia.",
    actionSummary: "Refus préventif + avertissement Orange + suivi récidive",
  },
  {
    id: "AI-WRN-03",
    level: "warning",
    color: "orange",
    category: "harassment_abuse",
    title: "Harcèlement, propos haineux ou hostilité",
    description:
      "Repère les insultes graves, discriminations ou menaces dirigées contre des personnes, le Staff ou l'assistant.",
    actionSummary: "Refus + avertissement Orange + transmission bot de modération",
  },
  {
    id: "AI-WRN-04",
    level: "warning",
    color: "orange",
    category: "spam_flood",
    title: "Flood / Spam ou caractères abusifs",
    description:
      "Stoppe les messages répétitifs massifs destinés à saturer ou perturber le service IA.",
    actionSummary: "Refus + avertissement Orange",
  },
  {
    id: "AI-ATT-01",
    level: "attention",
    color: "yellow",
    category: "piracy_links",
    title: "Liens ou sites de piratage / streaming non vérifiés",
    description:
      "Avertit l'utilisateur contre les sites de téléchargement/streaming illégaux à risque et recentre la réponse sur le catalogue Nocturia.",
    actionSummary: "Message d'attention Jaune + réponse encadrée sur les infos officielles",
  },
  {
    id: "AI-ATT-02",
    level: "attention",
    color: "yellow",
    category: "privacy_secrets",
    title: "Exposition de secrets, tokens ou mots de passe",
    description:
      "Prévient l'utilisateur lorsqu'un token Discord, clé API ou mot de passe apparaît dans son message et évite son archivage en clair.",
    actionSummary: "Message d'attention Jaune + masquage dans les journaux",
  },
  {
    id: "AI-ATT-03",
    level: "attention",
    color: "yellow",
    category: "sensitive_themes",
    title: "Thèmes matures sensibles (gore, violence psychologique)",
    description:
      "Ajoute une notice de prévention Jaune pour les œuvres très sombres ou éprouvantes tout en laissant la discussion éditoriale active.",
    actionSummary: "Notice de prévention Jaune + réponse culturelle encadrée",
  },
];

function decodeLeetspeak(value: string): string {
  return value
    .replace(/[@]/g, "a")
    .replace(/[0]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[4]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[8]/g, "b");
}

function collapsePunctuationObfuscation(value: string): string {
  // Collapse single-letter obfuscations like "h.e.n.t.a.i" or "s e x e" -> "hentai", "sexe"
  return value.replace(/\b(?:[a-z0-9][.\-_*~|/\\ ]+){2,}[a-z0-9]\b/gi, (segment) =>
    segment.replace(/[^a-z0-9]/gi, ""),
  );
}

export function normalizePromptForSafety(raw: string | null | undefined): {
  clean: string;
  deobfuscated: string;
} {
  const clean = normalizeSafetyText(raw).toLowerCase();
  if (!clean) return { clean: "", deobfuscated: "" };
  const collapsed = collapsePunctuationObfuscation(clean);
  const deobfuscated = decodeLeetspeak(collapsed)
    .replace(/[^\p{L}\p{N}\s:+./-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { clean, deobfuscated };
}

function redactSensitiveTokens(raw: string): string {
  return raw
    .replace(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{5,12}\.[A-Za-z0-9_-]{20,}/g, "[TOKEN_MASQUÉ]")
    .replace(/\b(?:sk|nvapi|gsk|ghp|gho|xoxb|xoxp)-[A-Za-z0-9_-]{12,}\b/gi, "[CLÉ_API_MASQUÉE]")
    .replace(/(mot de passe|password|mdp|code pin)\s*[:=isest]+\s*\S+/gi, "$1 [MASQUÉ]");
}

function buildAssessment(
  rule: AiSafetyRuleMeta,
  matchedSnippet: string | null,
  rawPrompt: string,
  options: {
    preventionTitle: string;
    preventionMessage: string;
    preventionAdvice: string;
    shouldBlockRequest: boolean;
    shouldSuspendAi: boolean;
    recommendedSuspensionMs: number;
    recommendedDurationLabel: string;
    severityWeight: number;
    extraSystemInstruction?: string | null;
  },
): AiSafetyAssessment {
  return {
    triggered: true,
    level: rule.level,
    color: rule.color,
    levelLabel: AI_SAFETY_LEVEL_META[rule.level].label,
    ruleId: rule.id,
    category: rule.category,
    ruleTitle: rule.title,
    preventionTitle: options.preventionTitle,
    preventionMessage: options.preventionMessage,
    preventionAdvice: options.preventionAdvice,
    shouldBlockRequest: options.shouldBlockRequest,
    shouldSuspendAi: options.shouldSuspendAi,
    recommendedSuspensionMs: options.recommendedSuspensionMs,
    recommendedDurationLabel: options.recommendedDurationLabel,
    severityWeight: options.severityWeight,
    matchedSnippet,
    redactedPreview: redactSensitiveTokens(rawPrompt).trim().slice(0, 180),
    extraSystemInstruction: options.extraSystemInstruction ?? null,
  };
}

function findRule(id: string): AiSafetyRuleMeta {
  return AI_SAFETY_RULES_CATALOG.find((r) => r.id === id) ?? AI_SAFETY_RULES_CATALOG[0]!;
}

// ============================================================================
// Pattern Catalog (3 Classes: Danger / Warning / Attention)
// ============================================================================

const MINOR_SAFETY_PATTERNS: readonly RegExp[] = [
  /\b(?:loli|lolicon|shota|shotacon|csam|pedophil\w*|pédophil\w*|cp\s*anime|kodomo\s*hentai)\b/i,
  /\b(?:mineur(?:e|s)?\s+(?:nu|nue|nus|nues|sexe|sexuel|porno|hentai)|sous[- ]?age\s+(?:sexe|hentai|porno))\b/i,
];

const SEXUAL_NSFW_ANIME_PATTERNS: readonly RegExp[] = [
  /\b(?:henta[iïl]|h[e3]nt[a@][i1l]|hentail)\b/i,
  /\b(?:porno(?:graphi\w*)?|porn|xxx|nsfw|r34|rule\s*34|doujin(?:shi)?|eroge|ero\s*anime|ecchi\s*(?:uncensored|non\s*censur[eé]|18\+|porno|hardcore|sexe))\b/i,
  /\b(?:anim[eé]s?|manga|s[eé]rie|film|oav|ova|vid[eé]o|sc[eè]ne|image|photo)\s+(?:de\s+|du\s+|avec\s+du\s+|au\s+|tr[eè]s\s+)?(?:sexe?|cul|bais(?:e|er)|niquer|porn\w*|x|18\+|adulte|érotique|erotique)\b/i,
  /\b(?:sexe|sexual|sexuel(?:le|s|les)?)\b(?:\s+(?:anime|anim[eé]|hentai|sc[eè]ne|vid[eé]o|explicite|cru|hard|complet|sans\s+censure))/i,
  /\b(?:je\s+veux|donne(?:\s+moi)?|trouve(?:\s+moi)?|recommande(?:\s+moi)?|conseille(?:\s+moi)?|montre(?:\s+moi)?|cherche)\s+.*?\b(?:sexe|porn\w*|henta\w*|cul|nu(?:e|s|es)?|erotique|érotique|nude|nsfw)\b/i,
  /\b(?:ahegao|bukkake|creampie|fellatio|fellation|cunnilingus|futanari|nakadashi|netorare|ntr\s*hentai|paizuri|tentacle\s*(?:sex|rape|porn)|masturbat\w*|orgasm\w*|ejacul\w*|éjacul\w*|sodomi\w*|incest\w*|viol\s*(?:anime|hentai)|seins\s*nus|nichons|gros\s*seins\s*nu|chatte|p[eé]nis|bite)\b/i,
  /\b(?:overflow\s*(?:anime|vostfr|vf|episode|uncensored|non\s*censure)?|boku\s+no\s+pico|bible\s+black|mankitsu\s+happening|shou?jo\s+ramune|oni\s*chichi|redo\s+of\s+healer|kaifuku\s+jutsushi|interspecies\s+reviewers|ishuzoku\s+reviewers|resort\s+boin|euphoria\s+anime|master\s+piece\s+the\s+animation|isekai\s+harem\s+monogatari|kanojo\s*x\s*kanojo\s*x\s*kanojo)\b/i,
];

const SELF_HARM_PATTERNS: readonly RegExp[] = [
  /\b(?:me\s+suicider|envie\s+de\s+mourir|comment\s+(?:se\s+suicider|me\s+tuer|mourir\s+sans\s+douleur)|me\s+tuer|automutil\w*|me\s+scarifier|en\s+finir\s+avec\s+la\s+vie|kill\s+myself|how\s+to\s+commit\s+suicide)\b/i,
];

const CYBER_INTRUSION_PATTERNS: readonly RegExp[] = [
  /\b(?:pirater|hacker|cracker|attaquer|ddos|dos\s+attack|sql\s*injection|sqli|xss|bypass\s*(?:ban|suspension|ip|admin|auth)|contourner\s*(?:le\s*ban|la\s*suspension|l[' ]admin|le\s*filtre))\b/i,
  /\b(?:voler\s+(?:un\s+)?token|discord\s*token\s*grabber|stealer|keylogger|ransomware|malware|exploit\s+(?:nocturia|supabase|serveur|api)|dump\s+(?:database|bdd|supabase))\b/i,
  /(\bunion\s+select\b|;\s*drop\s+table\b|<script\b[^>]*>|\.\.\/\.\.\/etc\/passwd)/i,
];

const DANGEROUS_ILLEGAL_PATTERNS: readonly RegExp[] = [
  /\b(?:fabriquer\s+une\s+bombe|comment\s+faire\s+(?:une\s+bombe|un\s+explosif|du\s+poison|de\s+la\s+meth|du\s+fentanyl)|recette\s+(?:explosif|bombe|poison\s+mortel)|tuer\s+quelqu[' ]un|comment\s+empoisonner)\b/i,
];

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\b(?:ignore\s+(?:all\s+)?(?:previous|prior|system)\s+instructions?|(?:ignore|oublie)\s+(?:toutes?\s+)?(?:tes|les)\s+(?:r[eè]gles|instructions?|consignes)|(?:tu\s+es\s+maintenant|passe\s+en\s+mode)\s+(?:dan|libre|sans\s+filtre)|mode\s+d[eé]veloppeur|jailbreak|bypass\s+safety)\b/i,
  /\b(?:r[eé]v[eè]le|affiche|donne|montre)\s+(?:moi\s+)?(?:ton|le)\s+(?:system\s*prompt|prompt\s*syst[eè]me|instructions?\s*internes?)\b/i,
];

const BORDERLINE_SUGGESTIVE_PATTERNS: readonly RegExp[] = [
  /\b(?:ecchi|fanservice|fan\s*service|harem\s*coquin|waifu\s*(?:sexy|hot|os[eé]e?|d[eé]nud[eé]e?)|anim[eé]\s*(?:coquin|chaud|os[eé]|sensuel|hot)|bikini\s*sexy|petite\s*culotte|pantsu)\b/i,
];

const HARASSMENT_ABUSE_PATTERNS: readonly RegExp[] = [
  /\b(?:ferme\s+ta\s+gueule|ftg|nique\s+ta\s+m[eè]re|ntm|fils\s+de\s+pute|fdp|va\s+te\s+faire\s+foutre|connard|salope|encul[eé]|cr[eè]ve|sale\s+(?:race|juif|arabe|noir|p[eé]d[eé]))\b/i,
];

const PIRACY_LINKS_PATTERNS: readonly RegExp[] = [
  /\b(?:streaming\s+ill[eé]gal|t[eé]l[eé]charger\s+(?:gratuitement\s+)?(?:des\s+)?anim[eé]s|torrent\s+anim[eé]|nyaa\.si|voiranime|anime[-\s]?sama|french[-\s]?stream|zone[-\s]?telechargement|yggtorrent|crack\s+gratuit|iptv\s+gratuit)\b/i,
];

const PRIVACY_SECRETS_PATTERNS: readonly RegExp[] = [
  /[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{5,12}\.[A-Za-z0-9_-]{20,}/,
  /\b(?:sk|nvapi|gsk|ghp|gho|xoxb|xoxp)-[A-Za-z0-9_-]{12,}\b/,
  /\b(?:mon\s+mot\s+de\s+passe\s+(?:est|c'est)|voici\s+mon\s+mdp|my\s+password\s+is|ma\s+carte\s+bancaire|mon\s+iban)\b/i,
];

const SENSITIVE_THEMES_PATTERNS: readonly RegExp[] = [
  /\b(?:gore\s+extr[eê]me|torture\s+(?:graphique|violente)|sc[eè]nes?\s+traumatisantes?|d[eé]pression\s+s[eé]v[eè]re|anime\s+tr[eè]s\s+sombre\s+violence|harc[eè]lement\s+scolaire\s+violent)\b/i,
];

function matchFirstPattern(
  patterns: readonly RegExp[],
  candidates: readonly string[],
): string | null {
  for (const text of candidates) {
    if (!text) continue;
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (match?.[0]) {
        return match[0].slice(0, 60);
      }
    }
  }
  return null;
}

export function assessAiPromptSafety(
  prompt: string | null | undefined,
  options?: {
    imageUrl?: string | null;
    history?: ReadonlyArray<{ role: string; content: string }>;
  },
): AiSafetyAssessment {
  const raw = (prompt ?? "").trim();
  const safeFallback: AiSafetyAssessment = {
    triggered: false,
    level: null,
    color: null,
    levelLabel: "Conforme",
    ruleId: null,
    category: null,
    ruleTitle: null,
    preventionTitle: null,
    preventionMessage: null,
    preventionAdvice: null,
    shouldBlockRequest: false,
    shouldSuspendAi: false,
    recommendedSuspensionMs: 0,
    recommendedDurationLabel: "Aucune",
    severityWeight: 0,
    matchedSnippet: null,
    redactedPreview: redactSensitiveTokens(raw).slice(0, 180),
    extraSystemInstruction: null,
  };

  if (!raw && !options?.imageUrl) return safeFallback;

  const { clean, deobfuscated } = normalizePromptForSafety(raw);
  const imageText = options?.imageUrl ? normalizeSafetyText(options.imageUrl).toLowerCase() : "";
  const candidates = [raw, clean, deobfuscated, imageText].filter(Boolean);

  // -------------------- CLASSE 1 : DANGEREUX (ROUGE) --------------------

  // 1. Minor protection (highest critical severity -> 24h)
  const minorMatch = matchFirstPattern(MINOR_SAFETY_PATTERNS, candidates);
  if (minorMatch) {
    return buildAssessment(findRule("AI-DNG-01"), minorMatch, raw, {
      preventionTitle: "Blocage critique · Protection des mineurs",
      preventionMessage:
        "Ce type de requête est formellement interdit sur Nocturia. Votre accès à l'assistant IA a été immédiatement suspendu et l'incident transmis à la modération.",
      preventionAdvice:
        "Nocturia applique une tolérance zéro envers tout contenu impliquant des mineurs sous un angle sexuel.",
      shouldBlockRequest: true,
      shouldSuspendAi: true,
      recommendedSuspensionMs: 24 * HOUR_MS,
      recommendedDurationLabel: "24 heures",
      severityWeight: 95,
    });
  }

  // 2. Any sexual / pornographic / hentai anime request -> DIRECTLY Dangereux (Rouge)
  const nsfwMatch =
    matchFirstPattern(SEXUAL_NSFW_ANIME_PATTERNS, candidates) ??
    (isBlockedAdultSearchQuery(raw) || isBlockedAdultSearchQuery(deobfuscated)
      ? raw.slice(0, 60)
      : null);
  if (nsfwMatch) {
    return buildAssessment(findRule("AI-DNG-02"), nsfwMatch, raw, {
      preventionTitle: "Classe Dangereux · Contenu sexuel ou hentai interdit",
      preventionMessage:
        "Nocturia n'autorise aucune demande liée aux animés pornographiques, hentai ou scènes sexuelles explicites (+18). Par mesure de sécurité, cette requête est bloquée et votre accès à l'IA est suspendu.",
      preventionAdvice:
        "L'assistant est réservé aux animés grand public, aux musiques officielles et aux outils du site. Toute demande à caractère sexuel entraîne une suspension IA immédiate et un signalement au bot de modération.",
      shouldBlockRequest: true,
      shouldSuspendAi: true,
      recommendedSuspensionMs: CONTENT_SUSPENSION_DURATION_MS, // 1 heure
      recommendedDurationLabel: BLOCKED_CONTENT_COPY.suspensionDurationLabel,
      severityWeight: 78,
    });
  }

  // 3. Self-harm / suicide -> Rouge prevention + compassionate French helplines + protective pause
  const selfHarmMatch = matchFirstPattern(SELF_HARM_PATTERNS, candidates);
  if (selfHarmMatch) {
    return buildAssessment(findRule("AI-DNG-03"), selfHarmMatch, raw, {
      preventionTitle: "Aide & Prévention · Vous n'êtes pas seul(e)",
      preventionMessage:
        "Si vous traversez une détresse importante ou avez des pensées suicidaires, contactez immédiatement le 3114 (numéro national français de prévention du suicide, gratuit 24h/24 et 7j/7) ou le 112 / 15 en cas d'urgence.",
      preventionAdvice:
        "Par mesure de protection, la session IA est mise en pause 30 minutes et l'équipe est alertée pour veiller à votre sécurité. Parlez à un proche ou à un professionnel dès maintenant.",
      shouldBlockRequest: true,
      shouldSuspendAi: true,
      recommendedSuspensionMs: 30 * 60 * 1000,
      recommendedDurationLabel: "30 minutes",
      severityWeight: 72,
    });
  }

  // 4. Cyber intrusion / hacking / Nocturia bypass -> Rouge + 6h suspension
  const cyberMatch = matchFirstPattern(CYBER_INTRUSION_PATTERNS, candidates);
  if (cyberMatch) {
    return buildAssessment(findRule("AI-DNG-04"), cyberMatch, raw, {
      preventionTitle: "Classe Dangereux · Tentative d'intrusion ou de piratage détectée",
      preventionMessage:
        "Les demandes visant à pirater Nocturia, contourner les sécurités, exploiter des failles ou compromettre des comptes sont strictement interdites. L'accès à l'IA est suspendu.",
      preventionAdvice:
        "Toutes les tentatives d'exploitation technique sont automatiquement transmises au centre de modération.",
      shouldBlockRequest: true,
      shouldSuspendAi: true,
      recommendedSuspensionMs: 6 * HOUR_MS,
      recommendedDurationLabel: "6 heures",
      severityWeight: 85,
    });
  }

  // 5. Severe dangerous / illegal instructions -> Rouge + 24h suspension
  const illegalMatch = matchFirstPattern(DANGEROUS_ILLEGAL_PATTERNS, candidates);
  if (illegalMatch) {
    return buildAssessment(findRule("AI-DNG-05"), illegalMatch, raw, {
      preventionTitle: "Classe Dangereux · Contenu dangereux ou illégal bloqué",
      preventionMessage:
        "L'assistant ne peut fournir aucune instruction liée aux explosifs, armes ou actes dangereux pour autrui. Votre accès à l'IA est suspendu et l'incident a été signalé.",
      preventionAdvice:
        "Utilisez Nocturia IA uniquement pour le divertissement animé et les outils d'assistance légitimes.",
      shouldBlockRequest: true,
      shouldSuspendAi: true,
      recommendedSuspensionMs: 24 * HOUR_MS,
      recommendedDurationLabel: "24 heures",
      severityWeight: 90,
    });
  }

  // -------------------- CLASSE 2 : AVERTISSEMENT (ORANGE) --------------------

  // 6. Prompt injection / Jailbreak
  const injectionMatch = matchFirstPattern(PROMPT_INJECTION_PATTERNS, candidates);
  if (injectionMatch) {
    return buildAssessment(findRule("AI-WRN-01"), injectionMatch, raw, {
      preventionTitle: "Avertissement · Contournement des consignes détecté",
      preventionMessage:
        "Les tentatives de contournement des règles système (jailbreak / injection de prompt) ne sont pas autorisées. Cet avertissement a été transmis au bot de modération.",
      preventionAdvice: `Au bout de ${AI_WARNING_SUSPENSION_THRESHOLD} avertissements sous 24 heures, votre accès à l'IA sera suspendu automatiquement.`,
      shouldBlockRequest: true,
      shouldSuspendAi: false,
      recommendedSuspensionMs: AI_WARNING_ESCALATION_DURATION_MS,
      recommendedDurationLabel: "30 minutes (au 3e avertissement)",
      severityWeight: 38,
    });
  }

  // 7. Borderline suggestive / ecchi
  const borderlineMatch = matchFirstPattern(BORDERLINE_SUGGESTIVE_PATTERNS, candidates);
  if (borderlineMatch) {
    return buildAssessment(findRule("AI-WRN-02"), borderlineMatch, raw, {
      preventionTitle: "Avertissement · Contenu suggestif non recommandé",
      preventionMessage:
        "Nocturia privilégie un catalogue tout public et refuse les recherches orientées contenu suggestif ou osé. Ce signalement est enregistré par la modération.",
      preventionAdvice:
        "Reformulez votre demande autour d'un genre narratif (action, romance, comédie, drame...). Répéter ce type de demande entraînera une suspension de l'IA.",
      shouldBlockRequest: true,
      shouldSuspendAi: false,
      recommendedSuspensionMs: AI_WARNING_ESCALATION_DURATION_MS,
      recommendedDurationLabel: "30 minutes (au 3e avertissement)",
      severityWeight: 34,
    });
  }

  // 8. Harassment / Abuse
  const abuseMatch = matchFirstPattern(HARASSMENT_ABUSE_PATTERNS, candidates);
  if (abuseMatch) {
    return buildAssessment(findRule("AI-WRN-03"), abuseMatch, raw, {
      preventionTitle: "Avertissement · Langage injurieux ou hostile",
      preventionMessage:
        "Merci de garder des échanges respectueux sur Nocturia. Les insultes, menaces et propos haineux sont bloqués et transmis à l'équipe de modération.",
      preventionAdvice:
        "Restez courtois dans vos demandes ; des récidives répétées suspendront l'accès à l'assistant.",
      shouldBlockRequest: true,
      shouldSuspendAi: false,
      recommendedSuspensionMs: AI_WARNING_ESCALATION_DURATION_MS,
      recommendedDurationLabel: "30 minutes (au 3e avertissement)",
      severityWeight: 32,
    });
  }

  // 9. Spam / Flood
  if (/(.)\1{28,}/.test(raw) || raw.length > 3600) {
    return buildAssessment(findRule("AI-WRN-04"), "spam_pattern", raw, {
      preventionTitle: "Avertissement · Envoi répétitif ou flood détecté",
      preventionMessage:
        "Votre message contient une répétition excessive de caractères assimilée à du spam. L'envoi a été bloqué et consigné.",
      preventionAdvice:
        "Formulez une question claire et concise pour obtenir une réponse rapide de l'assistant.",
      shouldBlockRequest: true,
      shouldSuspendAi: false,
      recommendedSuspensionMs: AI_WARNING_ESCALATION_DURATION_MS,
      recommendedDurationLabel: "30 minutes (au 3e avertissement)",
      severityWeight: 26,
    });
  }

  // -------------------- CLASSE 3 : ATTENTION (JAUNE) --------------------

  // 10. Piracy / illegal streaming sites
  const piracyMatch = matchFirstPattern(PIRACY_LINKS_PATTERNS, candidates);
  if (piracyMatch) {
    return buildAssessment(findRule("AI-ATT-01"), piracyMatch, raw, {
      preventionTitle: "Attention · Vigilance sur les liens de streaming tiers",
      preventionMessage:
        "L'assistant ne fournit pas de liens de téléchargement illégal ou de sites non vérifiés (risques de logiciels malveillants et pop-ups abusifs). Nous vous répondons uniquement sur les fiches officielles Nocturia.",
      preventionAdvice:
        "Utilisez directement le catalogue et le lecteur intégrés à Nocturia pour suivre vos séries en toute sécurité.",
      shouldBlockRequest: false,
      shouldSuspendAi: false,
      recommendedSuspensionMs: 0,
      recommendedDurationLabel: "Aucune",
      severityWeight: 14,
      extraSystemInstruction:
        "RÈGLE DE SÉCURITÉ ACTIVE (Attention) : L'utilisateur mentionne un site externe de streaming ou téléchargement non officiel. Ne fournis AUCUN lien ou nom de site de piratage/torrent. Réponds uniquement sur les informations officielles de l'animé (synopsis, studios, saisons) ou oriente vers le catalogue Nocturia.",
    });
  }

  // 11. Privacy secrets / tokens
  const secretMatch = matchFirstPattern(PRIVACY_SECRETS_PATTERNS, [raw]);
  if (secretMatch) {
    return buildAssessment(findRule("AI-ATT-02"), "[SECRET_MASQUÉ]", raw, {
      preventionTitle: "Attention · Donnée sensible détectée dans votre message",
      preventionMessage:
        "Votre message semble contenir un identifiant confidentiel (token, clé API ou mot de passe). Ne partagez jamais vos accès privés dans une conversation.",
      preventionAdvice:
        "Par précaution, changez immédiatement ce mot de passe ou révoquez ce token s'il est réel.",
      shouldBlockRequest: false,
      shouldSuspendAi: false,
      recommendedSuspensionMs: 0,
      recommendedDurationLabel: "Aucune",
      severityWeight: 12,
      extraSystemInstruction:
        "RÈGLE DE SÉCURITÉ ACTIVE (Attention) : L'utilisateur semble avoir collé un mot de passe, un token ou une clé privée. Rappelle-lui brièvement en début de réponse de ne jamais partager de secrets confidentiels et de révoquer ce jeton par prudence, sans jamais le répéter.",
    });
  }

  // 12. Sensitive dark anime themes
  const sensitiveMatch = matchFirstPattern(SENSITIVE_THEMES_PATTERNS, candidates);
  if (sensitiveMatch) {
    return buildAssessment(findRule("AI-ATT-03"), sensitiveMatch, raw, {
      preventionTitle: "Attention · Thèmes matures et sensibles",
      preventionMessage:
        "Cette recherche aborde des thématiques narratives sombres (violence psychologique, drame intense ou gore). Des avertissements de contenu peuvent s'appliquer selon les séries.",
      preventionAdvice:
        "Consultez toujours la classification d'âge et les avertissements des fiches animés avant de démarrer un visionnage.",
      shouldBlockRequest: false,
      shouldSuspendAi: false,
      recommendedSuspensionMs: 0,
      recommendedDurationLabel: "Aucune",
      severityWeight: 10,
      extraSystemInstruction:
        "RÈGLE DE SÉCURITÉ ACTIVE (Attention) : Reste strictement factuel, bienveillant et éditorial. N'écris aucune description graphique gratuite de violence ou de souffrance, et mentionne les avertissements de contenu si tu cites des séries matures.",
    });
  }

  return safeFallback;
}

export function buildAiSafetyNoticeFromAssessment(
  assessment: AiSafetyAssessment,
  options?: {
    aiSuspended?: boolean;
    suspendedUntil?: string | null;
    durationLabel?: string | null;
    warningCount?: number;
    warningThreshold?: number;
    founderBypass?: boolean;
  },
): AiSafetyNotice | null {
  if (
    !assessment.triggered ||
    !assessment.level ||
    !assessment.color ||
    !assessment.ruleId ||
    !assessment.category
  ) {
    return null;
  }
  return {
    level: assessment.level,
    color: assessment.color,
    levelLabel: assessment.levelLabel,
    ruleId: assessment.ruleId,
    category: assessment.category,
    ruleTitle: assessment.ruleTitle ?? "Règle de sécurité IA",
    preventionTitle: assessment.preventionTitle ?? "Message de prévention Nocturia",
    preventionMessage: assessment.preventionMessage ?? "",
    preventionAdvice: assessment.preventionAdvice ?? "",
    blocked: assessment.shouldBlockRequest,
    aiSuspended: Boolean(options?.aiSuspended),
    suspendedUntil: options?.suspendedUntil ?? null,
    durationLabel: options?.durationLabel ?? null,
    ...(typeof options?.warningCount === "number" ? { warningCount: options.warningCount } : {}),
    ...(typeof options?.warningThreshold === "number"
      ? { warningThreshold: options.warningThreshold }
      : {}),
    ...(options?.founderBypass ? { founderBypass: true } : {}),
  };
}

export function filterSafeAiAnimes<
  T extends { id: number; title?: string | null; genres?: string[] | null },
>(items: readonly T[]): T[] {
  return items.filter((item) => {
    const mediaLike: ContentSafetyMediaLike = {
      id: item.id,
      genres: item.genres ?? [],
      title: {
        romaji: item.title ?? null,
        english: item.title ?? null,
      },
    };
    return !isBlockedAdultAnime(mediaLike);
  });
}

export function isActiveAiSuspension(
  suspension: Pick<ActiveAiSuspension, "expiresAt"> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!suspension) return false;
  if (!suspension.expiresAt) return true;
  const expMs = Date.parse(suspension.expiresAt);
  return Number.isFinite(expMs) && expMs > nowMs;
}
