import { splitSuspensionReasonDetails } from "./content-safety";

export type SuspensionKind = "temporary" | "network" | "permanent";

export interface SuspensionPresentationInput {
  reason: string | null | undefined;
  expiresAt?: string | null;
  durationLabel?: string | null;
  banKind?: "account" | "network";
}

export interface SuspensionPresentation {
  kind: SuspensionKind;
  kicker: string;
  title: string;
  lead: string;
  measureLabel: string;
  cleanReason: string;
  statusHeadline: string;
  statusNote: string;
  appealSteps: readonly string[];
}

const ROBOTIC_PREFIXES = [
  /^\[(?:MOD[-_\s]?BOT|AUTO[-_\s]?MOD|BOT|SHIELD|SYSTEM)\]\s*[:—–-]?\s*/i,
  /^(?:BAN_SHIELD|AUTO_BAN|MODERATION_BOT)\s*[:—–-]?\s*/i,
  /^motif\s*[:—–-]\s*/i,
];

const DEFAULT_FALLBACK_REASON = "Non-respect des règles de la communauté Nocturia";

export function classifySuspensionKind(
  input: Pick<SuspensionPresentationInput, "expiresAt" | "banKind">,
): SuspensionKind {
  if (input.banKind === "network") return "network";
  if (input.expiresAt && Number.isFinite(Date.parse(input.expiresAt))) {
    return "temporary";
  }
  return "permanent";
}

export function sanitizeModerationReason(raw: string | null | undefined): string {
  const { officialReason } = splitSuspensionReasonDetails(raw);
  let cleaned = officialReason.trim();
  for (const pattern of ROBOTIC_PREFIXES) {
    cleaned = cleaned.replace(pattern, "").trim();
  }
  if (!cleaned || /^votre compte a été suspendu\.?$/i.test(cleaned)) {
    return DEFAULT_FALLBACK_REASON;
  }
  return cleaned;
}

export function buildSuspensionPresentation(
  input: SuspensionPresentationInput,
): SuspensionPresentation {
  const kind = classifySuspensionKind(input);
  const hasExpiry = Boolean(input.expiresAt && Number.isFinite(Date.parse(input.expiresAt)));
  const cleanReason = sanitizeModerationReason(input.reason);

  if (kind === "network") {
    return {
      kind,
      kicker: "Protection réseau",
      title: "Accès restreint sur cet appareil",
      lead: "Une mesure de modération active s'applique actuellement à cette connexion ou à cet appareil. Si tu utilises un réseau partagé ou penses qu'il s'agit d'une erreur, notre équipe peut vérifier ta situation.",
      measureLabel: hasExpiry ? "Restriction réseau temporaire" : "Restriction réseau",
      cleanReason,
      statusHeadline: hasExpiry ? "Réouverture automatique" : "Vérification manuelle",
      statusNote: hasExpiry
        ? "L'accès sera rétabli automatiquement à la fin du décompte affiché."
        : "Un modérateur peut examiner la situation et lever le blocage en cas d'erreur.",
      appealSteps: [
        "Conserve la date et le motif affichés dans le récapitulatif.",
        "Rejoins le serveur Discord officiel et ouvre une demande auprès de l'équipe.",
        "Précise si tu utilises un VPN, un Wi-Fi public ou un réseau partagé.",
      ],
    };
  }

  if (kind === "temporary") {
    return {
      kind,
      kicker: "Pause temporaire",
      title: "Ton accès est temporairement mis en pause",
      lead: "Une suspension limitée dans le temps a été appliquée sur ton compte. Tu retrouveras automatiquement tes listes, tes profils et le catalogue dès la fin du décompte.",
      measureLabel: input.durationLabel
        ? `Suspension temporaire (${input.durationLabel})`
        : "Suspension temporaire",
      cleanReason,
      statusHeadline: "Rétablissement automatique",
      statusNote:
        "Aucune démarche n'est nécessaire : ton compte se réactivera automatiquement à l'échéance.",
      appealSteps: [
        "Vérifie l'heure de fin automatique indiquée dans le récapitulatif.",
        "Si tu penses qu'il s'agit d'une erreur, contacte l'équipe sur Discord.",
        "Indique ton pseudo Discord pour permettre une vérification rapide.",
      ],
    };
  }

  return {
    kind,
    kicker: "Décision de modération",
    title: "Ce compte n'a plus accès à Nocturia",
    lead: "L'accès à la plateforme a été clôturé par l'équipe de modération suite au motif ci-dessous. Si tu estimes que cette décision mérite un réexamen, tu peux nous écrire sur Discord.",
    measureLabel: "Suspension définitive",
    cleanReason,
    statusHeadline: "Accès clôturé",
    statusNote:
      "Chaque demande de réexamen est relue humainement par un membre de l'équipe Nocturia.",
    appealSteps: [
      "Note la date et le motif indiqués dans le récapitulatif ci-dessus.",
      "Rejoins le serveur Discord et ouvre un ticket dans le salon support.",
      "Partage ton pseudo Discord ainsi que tout contexte utile à la relecture.",
    ],
  };
}
