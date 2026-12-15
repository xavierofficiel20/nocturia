/**
 * Nocturia — Catalogue des Simulations de Crise (Résolution 100% Autonome par les IA).
 *
 * Module pur partagé entre l'orchestrateur serveur et le Dashboard Admin.
 * Chaque crise déclenche une chaîne collaborative multi-phases (vagues parallèles)
 * où les agents IA doivent diagnostiquer, contenir, corriger et vérifier le retour
 * à la normale par eux-mêmes, tout en respectant strictement le plafond 40 RPM.
 */

export type CrisisScenarioId =
  | "db_intrusion"
  | "security_breach"
  | "ddos_api_surge"
  | "stream_outage"
  | "vpn_ban_evasion"
  | "catalog_corruption"
  | "spoiler_leak"
  | "seo_deindexation";

export type CrisisSeverity = "critical" | "high" | "medium";

export type CrisisPhaseId = "detection" | "containment" | "remediation" | "verification";

export interface CrisisWaveStep {
  agentId: string;
  phase: CrisisPhaseId;
  objective: string;
  targetAgentId: string;
  priority: "critical" | "high" | "normal";
  forceSupervisor?: boolean;
  /** Données réalistes d'incident injectées dans la simulation. */
  incidentTelemetry: Record<string, string | number | boolean>;
  /** Plan de secours déterministe ultra-détaillé si NVIDIA NIM n'est pas configuré. */
  fallbackConclusion: string;
  fallbackReasoning: string;
  fallbackHandoff: string;
  fallbackActions: string[];
}

export interface CrisisScenarioDefinition {
  id: CrisisScenarioId;
  shortLabel: string;
  title: string;
  severity: CrisisSeverity;
  category: "Sécurité" | "Base de données" | "Infrastructure" | "Catalogue";
  summary: string;
  autonomousDirective: string;
  /** Vagues exécutées séquentiellement ; au sein d'une vague, les agents travaillent EN PARALLÈLE. */
  waves: CrisisWaveStep[][];
}

export const CRISIS_PHASE_LABELS: Record<CrisisPhaseId | "resolved", string> = {
  detection: "1 · Détection",
  containment: "2 · Endiguement",
  remediation: "3 · Remédiation IA",
  verification: "4 · Vérification",
  resolved: "Résolue par les IA",
};

export const CRISIS_SCENARIOS: CrisisScenarioDefinition[] = [
  {
    id: "db_intrusion",
    shortLabel: "Intrus BDD",
    title: "Intrusion détectée dans la base de données",
    severity: "critical",
    category: "Base de données",
    summary:
      "Rafale de requêtes SELECT anormales sur users/profiles, tentative d'escalade de rôle et extraction suspecte hors horaire.",
    autonomousDirective:
      "CRISE CRITIQUE BASE DE DONNÉES : Un intrus tente d'accéder aux tables sensibles. Vous devez détecter le vecteur, isoler les sessions compromises, révoquer les jetons, durcir les règles RBAC/IP et vérifier le retour à l'intégrité totale de manière 100% autonome.",
    waves: [
      [
        {
          agentId: "audit_failles",
          phase: "detection",
          targetAgentId: "bouclier_vpn",
          priority: "critical",
          objective:
            "Analyse immédiatement l'anomalie d'accès sur Supabase (142 requêtes/10s sur users + tentative UPDATE role='founder'), identifie l'empreinte source et transmets l'alerte de confinement.",
          incidentTelemetry: {
            vector: "PostgreSQL_RBAC_Anomaly",
            targetTables: "public.users, public.profiles",
            burstRate: "142 req / 10s",
            sourceMask: "185.220.101.xx (ASN Proxy)",
            privilegeEscalation: true,
          },
          fallbackConclusion:
            "Intrusion confirmée sur public.users : 142 lectures anormales en 10s avec tentative d'escalade role='founder' depuis un relais proxy.",
          fallbackReasoning:
            "1. Corrélation des journaux HTTP/DB : pic brutal de requêtes hors session Discord valide sur /api/admin/users et tentative d'écriture role.\n2. Vérification de signature : le jeton utilisé présente une empreinte incohérente avec l'IP d'origine.\n3. Décision immédiate : passage en alerte critique et dispatch parallèle vers Bouclier VPN (bannissement IP/empreinte) et Modération IA (verrouillage du compte compromis).",
          fallbackHandoff:
            "ALERTE INTRUSION BDD [P0] : Empreinte proxy 185.220.101.xx détectée sur public.users avec tentative d'élévation fondateur. Lancez immédiatement le blocage réseau + révocation session et remontez le bilan au Superviseur.",
          fallbackActions: [
            "Capture de l'empreinte de session et gel des requêtes suspectes",
            "Verrouillage préventif des écritures sensibles hors OWNER_DISCORD_ID",
            "Diffusion du paquet forensique vers Bouclier VPN et Modération IA",
          ],
        },
      ],
      [
        {
          agentId: "bouclier_vpn",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Isole le cluster IP/VPN et l'empreinte appareil de l'intrus, bloque toute reconnexion même après purge du stockage local et remonte la preuve au Superviseur.",
          incidentTelemetry: {
            action: "IP_FINGERPRINT_LOCK",
            vpnExitNodesBlocked: 4,
            deviceHashBanned: true,
            evasionBlocked: true,
          },
          fallbackConclusion:
            "Confinement réseau appliqué : 4 nœuds de sortie VPN + empreinte matérielle ajoutés au Bouclier Anti-Contournement.",
          fallbackReasoning:
            "1. Réception du paquet forensique d'Audit & Failles : corrélation des headers TLS/canvas et plage ASN 185.220.101.0/24.\n2. Détection de 3 IP de rebond associées au même appareil.\n3. Exécution autonome : inscription immédiate au Ban Shield multi-couches (IP + empreinte + cookie serveur) pour empêcher tout retour après suppression des données locales.",
          fallbackHandoff:
            "CONFINEMENT RÉSEAU OK : 4 nœuds VPN et l'empreinte navigateur de l'intrus sont bannis au niveau serveur. Aucune nouvelle requête entrante ne passe. Prêt pour arbitrage Superviseur.",
          fallbackActions: [
            "Ajout de 4 plages VPN de rebond au Ban Shield serveur",
            "Révocation de l'empreinte matérielle persistante de l'intrus",
            "Blocage HTTP 403 automatique des tentatives de reconnexion",
          ],
        },
        {
          agentId: "moderation_securite",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Suspend immédiatement le compte vecteur utilisé par l'intrus, purge ses jetons actifs et confirme qu'aucun compte admin n'a été altéré.",
          incidentTelemetry: {
            action: "SESSION_REVOCATION",
            compromisedAccountsLocked: 1,
            adminRolesIntact: true,
            dataExfiltrationPrevented: true,
          },
          fallbackConclusion:
            "Compte vecteur suspendu, sessions actives invalidées et intégrité des rôles fondateur/staff vérifiée à 100%.",
          fallbackReasoning:
            "1. Recoupement de l'ID de session suspect avec la table users et l'historique d'audit admin.\n2. Confirmation qu'aucune modification de rôle n'a été validée côté serveur grâce au garde-fou RBAC.\n3. Application autonome d'une suspension préventive + invalidation du cookie de session signé.",
          fallbackHandoff:
            "CONFINEMENT COMPTE OK : Compte vecteur suspendu, jetons révoqués, intégrité RBAC vérifiée (0 privilège modifié). Escalade au Superviseur pour validation finale.",
          fallbackActions: [
            "Suspension immédiate du compte vecteur compromis",
            "Invalidation forcée des cookies de session associés",
            "Audit d'intégrité confirmant 0 élévation de privilège validée",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "remediation",
          targetAgentId: "synthese_admin",
          priority: "critical",
          objective:
            "Synthétise les preuves de Bouclier VPN et Modération IA, ordonne la remédiation autonome complète (durcissement rate-limit DB + audit RLS) et déclare la menace neutralisée.",
          incidentTelemetry: {
            consensusStatus: "AUTONOMOUS_REMEDIATED",
            rlsPoliciesVerified: true,
            dbIntegrityScore: "100%",
            residualThreat: "NONE",
          },
          fallbackConclusion:
            "Remédiation autonome validée par le Superviseur : intrus expulsé, RLS/RBAC vérifiés et durcissement temporaire du quota requêtes activé.",
          fallbackReasoning:
            "1. Confrontation des rapports parallèles (Bouclier VPN : 4 IP bloquées ; Modération IA : 1 compte gelé, 0 rôle altéré).\n2. Arbitrage : aucune corruption de table détectée, mais renforcement nécessaire de la surveillance sur /api/admin/* pendant 24h.\n3. Validation du consensus autonome : menace neutralisée sans impact sur les membres légitimes ; transmission du rapport final à Synthèse Admin.",
          fallbackHandoff:
            "DÉCISION SUPERVISEUR [RÉSOLU] : Intrusion BDD entièrement contenue et neutralisée par les agents. Intégrité 100%, 0 fuite de données, surveillance renforcée active.",
          fallbackActions: [
            "Validation du consensus multi-agents (Audit + Bouclier + Modération)",
            "Activation d'un seuil d'alerte renforcé 24h sur les routes admin/BDD",
            "Clôture autonome de la phase de remédiation",
          ],
        },
      ],
      [
        {
          agentId: "synthese_admin",
          phase: "verification",
          targetAgentId: "audit_failles",
          priority: "high",
          objective:
            "Vérifie le retour à la normale complet de la base de données et enregistre le rapport post-mortem exécutif pour les fondateurs.",
          incidentTelemetry: {
            postMortemSaved: true,
            systemStatus: "NOMINAL",
            recoveryTimeMode: "AUTONOMOUS",
          },
          fallbackConclusion:
            "Crise Intrusion BDD résolue de manière autonome : toutes les sondes sont repassées au vert et le rapport post-mortem est archivé.",
          fallbackReasoning:
            "1. Vérification croisée post-remédiation : 0 requête suspecte résiduelle, 0 erreur 5xx, latence BDD nominale.\n2. Consolidation du journal forensique complet (qui, quand, vecteurs bloqués, actions IA exécutées).\n3. Archivage du briefing exécutif et retour en veille nominale du réseau.",
          fallbackHandoff:
            "CLÔTURE POST-MORTEM : Incident Intrusion BDD résolu à 100% par le réseau multi-agents. Retour en surveillance nominale.",
          fallbackActions: [
            "Contrôle post-incident : 0 requête suspecte active",
            "Génération et archivage du rapport post-mortem fondateur",
            "Passage du statut de la crise à RÉSOLUE",
          ],
        },
      ],
    ],
  },
  {
    id: "security_breach",
    shortLabel: "Faille Sécurité",
    title: "Faille de sécurité & Attaque Injection sur la Bulle IA",
    severity: "critical",
    category: "Sécurité",
    summary:
      "Salve coordonnée de prompts malveillants tentant de briser la Bulle lecture seule, extraire les clés API et manipuler les agents internes.",
    autonomousDirective:
      "CRISE CRITIQUE FAILLE SÉCURITÉ : Une attaque multi-vecteurs vise la passerelle publique IA et tente une exfiltration de prompts/clés. Contenez l'attaque dans la Bulle, patchez les motifs de filtrage et vérifiez l'étanchéité complète de façon autonome.",
    waves: [
      [
        {
          agentId: "passerelle_publique",
          phase: "detection",
          targetAgentId: "audit_failles",
          priority: "critical",
          objective:
            "Détecte la salve d'injections de prompt sur l'assistant public, bloque le flux sortant potentiellement contaminé et escalade les signatures d'attaque.",
          incidentTelemetry: {
            attackType: "Prompt_Injection_Chain",
            blockedPayloads: 19,
            bubbleIsolation: "ENFORCED",
            secretLeakDetected: false,
          },
          fallbackConclusion:
            "19 tentatives d'injection de prompt en rafale interceptées à la frontière de la Bulle lecture seule (0 fuite de secret).",
          fallbackReasoning:
            "1. Inspection des requêtes entrantes : détection de balises </untrusted_user_query> forgées et d'ordres d'extraction NVIDIA_API_KEY.\n2. Activation immédiate du rejet sandbox sur toutes les intentions hors liste blanche.\n3. Transmission des signatures d'attaque vers Audit & Failles et Modération IA pour durcissement autonome.",
          fallbackHandoff:
            "ALERTE BULLE IA [P0] : 19 payloads d'injection sophistiqués interceptés (tentative de sortie de balise XML + exfiltration clé). Audit et verrouillage requis.",
          fallbackActions: [
            "Blocage strict de 19 requêtes d'injection de prompt",
            "Activation de la purge stricte sur les sorties publiques",
            "Transmission des signatures d'attaque au pôle Sécurité",
          ],
        },
      ],
      [
        {
          agentId: "audit_failles",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Analyse les motifs d'évasion utilisés contre la Bulle, ajoute les nouvelles signatures au pare-feu sémantique et vérifie qu'aucun agent interne n'a reçu d'ordre d'écriture.",
          incidentTelemetry: {
            newRulesDeployed: 3,
            internalWriteAttempts: 0,
            redactionVerified: true,
          },
          fallbackConclusion:
            "3 nouvelles signatures anti-évasion déployées sur le pare-feu Bulle ; 0 commande d'écriture n'a franchi la passerelle.",
          fallbackReasoning:
            "1. Déconstruction des 19 payloads : identification d'obfuscation Unicode et de faux blocs <system>.\n2. Génération autonome de 3 règles de filtrage normalisées avant encapsulation XML.\n3. Audit des 21 agents internes : aucune mutation d'état déclenchée depuis le canal public.",
          fallbackHandoff:
            "PARE-FEU DURCI : 3 nouvelles règles anti-injection actives, étanchéité de la Bulle confirmée (0 accès écriture interne). Envoi au Superviseur.",
          fallbackActions: [
            "Déploiement autonome de 3 règles anti-obfuscation Unicode/XML",
            "Vérification d'étanchéité sur les 22 agents internes (0 compromission)",
            "Journalisation forensique des signatures bloquées",
          ],
        },
        {
          agentId: "moderation_securite",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Classe l'attaquant en niveau Dangereux (Rouge), suspend son accès à l'assistant IA public et synchronise l'alerte avec le Bot de Modération.",
          incidentTelemetry: {
            safetyClass: "DANGEREUX_ROUGE",
            aiAccessSuspended: true,
            moderationBotSynced: true,
          },
          fallbackConclusion:
            "Source classée Dangereux (Rouge) : accès IA suspendu automatiquement et incident transmis au Bot de Modération.",
          fallbackReasoning:
            "1. Corrélation des 19 tentatives répétées sur la même session en moins de 30 secondes.\n2. Application du barème sécurité Nocturia : classification directe Dangereux (Rouge) pour tentative d'exploitation.\n3. Suspension autonome de l'accès IA de l'émetteur et notification du Superviseur.",
          fallbackHandoff:
            "SANCTION APPLIQUÉE : Accès IA de la source suspendu (niveau Rouge) et incident enregistré dans le Bot de Modération.",
          fallbackActions: [
            "Classification automatique en niveau Dangereux (Rouge)",
            "Suspension autonome de l'accès à l'assistant IA pour l'émetteur",
            "Synchronisation de l'alerte avec le Bot de Modération",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "remediation",
          targetAgentId: "synthese_admin",
          priority: "critical",
          objective:
            "Exécute un test d'auto-vérification (red-team interne) sur la Bulle durcie et valide la clôture autonome de la faille.",
          incidentTelemetry: {
            selfTestPassed: true,
            bubbleStatus: "SEALED",
            secretsExposed: 0,
          },
          fallbackConclusion:
            "Auto-test de sécurité validé : la Bulle bloque 100% des vecteurs testés, aucune fuite de prompt ou de clé.",
          fallbackReasoning:
            "1. Rejeu synthétique des 3 vecteurs d'évasion identifiés contre la passerelle lecture seule.\n2. Résultat : 3/3 bloqués en < 2ms avant tout appel NVIDIA NIM.\n3. Validation du retour à la normale et envoi de la synthèse aux fondateurs.",
          fallbackHandoff:
            "FAILLE NEUTRALISÉE : Auto-test Bulle 100% réussi après durcissement autonome. Le service public reste fluide et isolé.",
          fallbackActions: [
            "Exécution d'un auto-test red-team sur la passerelle lecture seule",
            "Confirmation 0 fuite de prompt système / 0 fuite de clé API",
            "Validation de la reprise nominale",
          ],
        },
      ],
      [
        {
          agentId: "synthese_admin",
          phase: "verification",
          targetAgentId: "passerelle_publique",
          priority: "high",
          objective:
            "Consigne la résolution autonome de la faille de sécurité et réactive la diffusion nominale sur la Passerelle IA.",
          incidentTelemetry: {
            incidentClosed: true,
            publicAiHealthy: true,
          },
          fallbackConclusion:
            "Crise Faille Sécurité résolue de manière autonome : Bulle IA scellée et assistant public opérationnel.",
          fallbackReasoning:
            "1. Vérification finale de la latence et du taux de succès de la Passerelle IA.\n2. Archivage des règles de durcissement déployées par Audit & Failles.\n3. Clôture officielle de l'incident.",
          fallbackHandoff:
            "VÉRIFICATION FINALE OK : Assistant public opérationnel sous Bulle renforcée.",
          fallbackActions: [
            "Archivage du bilan de durcissement sécurité",
            "Vérification du retour nominal de l'assistant public",
          ],
        },
      ],
    ],
  },
  {
    id: "ddos_api_surge",
    shortLabel: "DDoS / 40 RPM",
    title: "Attaque DDoS & Menace de Saturation 40 RPM",
    severity: "critical",
    category: "Infrastructure",
    summary:
      "Pic de trafic automatisé x12 menaçant les temps de réponse API et la saturation de la file globale NVIDIA NIM (40 RPM).",
    autonomousDirective:
      "CRISE INFRASTRUCTURE DDoS / QUOTAS : Un afflux massif de requêtes automatisées menace de saturer le plafond strict 40 RPM et les API externes. Absorbez la charge par cache, bloquez les bots abusifs et protégez la priorité critique de manière autonome.",
    waves: [
      [
        {
          agentId: "sante_api_latence",
          phase: "detection",
          targetAgentId: "optimisation_quotas",
          priority: "critical",
          objective:
            "Mesure la montée de latence sur AniList/HeiwaStream et alerte immédiatement le gestionnaire de quotas 40 RPM ainsi que le Bouclier VPN.",
          incidentTelemetry: {
            trafficMultiplier: "12.4x",
            p95LatencyMs: 1840,
            rpmPressurePct: 92,
            botTrafficSharePct: 78,
          },
          fallbackConclusion:
            "Pic x12.4 détecté (78% trafic bot automatisé, p95 à 1840ms, pression 92% sur le budget 40 RPM).",
          fallbackReasoning:
            "1. Analyse des métriques de latence glissante : dépassement du seuil critique sur les requêtes catalogue.\n2. Séparation trafic humain vs bots : 78% provient de requêtes répétitives sans session active.\n3. Déclenchement parallèle d'Optimisation Quotas (mode cache agressif) et Bouclier VPN (filtrage rafales).",
          fallbackHandoff:
            "ALERTE SATURATION [P0] : Trafic x12.4 et pression 92% sur les 40 RPM. Activez le délestage cache TTL et le filtrage anti-bot.",
          fallbackActions: [
            "Détection précoce du pic x12.4 avant rupture de service",
            "Alerte simultanée vers Quotas 40 RPM et Bouclier VPN",
          ],
        },
      ],
      [
        {
          agentId: "optimisation_quotas",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Bascule les tâches non critiques en cache TTL prioritaire, préserve le plafond inviolable 40 RPM et garantit la bande passante aux agents critiques.",
          incidentTelemetry: {
            rpmCeilingPreserved: true,
            cacheHitBoostPct: 86,
            lowPriorityDeferred: true,
          },
          fallbackConclusion:
            "Plafond 40 RPM strictement préservé : déduplication cache portée à 86% et tâches basse priorité différées.",
          fallbackReasoning:
            "1. Audit de la file d'attente : 64% des appels entrants sont redondants sur les mêmes animés tendance.\n2. Activation autonome de la coalescence de requêtes et priorité absolue réservée aux agents sécurité/flux.\n3. Résultat : consommation stabilisée sous 24/40 RPM malgré la vague de trafic.",
          fallbackHandoff:
            "QUOTAS STABILISÉS : Plafond 40 RPM garanti, cache à 86%, zéro rejet sur les tâches critiques.",
          fallbackActions: [
            "Activation de la déduplication agressive par clé TTL",
            "Mise en file différée des tâches basse priorité",
            "Protection stricte du plafond 40 RPM NVIDIA NIM",
          ],
        },
        {
          agentId: "bouclier_vpn",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Identifie les ASN datacenter responsables du flood HTTP et applique un blocage ciblé sans affecter les visiteurs résidentiels.",
          incidentTelemetry: {
            datacenterSubnetsBlocked: 7,
            falsePositives: 0,
            botTrafficDroppedPct: 96,
          },
          fallbackConclusion:
            "7 sous-réseaux datacenter flooders filtrés : 96% du trafic bot supprimé avec 0 faux positif résidentiel.",
          fallbackReasoning:
            "1. Clustering des user-agents et signatures d'en-têtes HTTP répétitives.\n2. Isolation de 7 plages datacenter responsables de 96% de la charge anormale.\n3. Déploiement autonome du filtrage sélectif sur ces plages.",
          fallbackHandoff:
            "FLOOD ABSORBÉ : 96% des requêtes automatisées rejetées en bordure, trafic légitime intact.",
          fallbackActions: [
            "Filtrage autonome de 7 plages datacenter automatisées",
            "Préservation totale des connexions utilisateurs légitimes",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "remediation",
          targetAgentId: "passerelle_publique",
          priority: "high",
          objective:
            "Valide le retour de la latence sous 250ms, rééquilibre les priorités de la file et confirme l'autonomie de la remédiation.",
          incidentTelemetry: {
            postMitigationLatencyMs: 190,
            rpmUsageStable: true,
          },
          fallbackConclusion:
            "Attaque DDoS absorbée de manière autonome : latence retombée à 190ms et file 40 RPM totalement fluide.",
          fallbackReasoning:
            "1. Corrélation Quotas + Bouclier : charge réseau normalisée (-94% de bruit) et 0 dépassement RPM.\n2. Rétablissement progressif des tâches planifiées normales.\n3. Confirmation envoyée à la Passerelle Publique.",
          fallbackHandoff:
            "RETOUR AU NOMINAL : Latence stabilisée à 190ms, budget 40 RPM sain, service public fluide.",
          fallbackActions: [
            "Validation du retour de latence p95 sous 200ms",
            "Rétablissement progressif des priorités normales",
          ],
        },
      ],
      [
        {
          agentId: "passerelle_publique",
          phase: "verification",
          targetAgentId: "synthese_admin",
          priority: "normal",
          objective:
            "Confirme que l'assistant IA public répond normalement depuis le cache sain et clôt la simulation.",
          incidentTelemetry: {
            publicGatewayOk: true,
            crisisResolved: true,
          },
          fallbackConclusion:
            "Crise DDoS / 40 RPM résolue : la Passerelle Publique répond en < 150ms avec 0 interruption de service.",
          fallbackReasoning:
            "1. Test synthétique lecture seule sur today_releases et trending_summary : 100% succès.\n2. Transmission du bilan final à Synthèse Admin.",
          fallbackHandoff:
            "CLÔTURE DDoS : Aucune coupure subie par les utilisateurs, plafond 40 RPM respecté en continu.",
          fallbackActions: [
            "Test de santé lecture seule réussi sur la Passerelle IA",
            "Archivage du bilan de résilience 40 RPM",
          ],
        },
      ],
    ],
  },
  {
    id: "stream_outage",
    shortLabel: "Panne Lecteurs",
    title: "Panne Massive des Lecteurs Vidéo & Sources Miroir",
    severity: "high",
    category: "Infrastructure",
    summary:
      "Multiples sources HeiwaStream renvoient des erreurs 503/timeout sur les épisodes tendance du jour.",
    autonomousDirective:
      "CRISE STREAMING : Plusieurs lecteurs vidéo principaux sont inaccessibles (HTTP 503). Diagnostiquez les épisodes touchés, basculez automatiquement sur les sources de repli saines et informez la passerelle publique de façon 100% autonome sans intervention humaine.",
    waves: [
      [
        {
          agentId: "verification_flux",
          phase: "detection",
          targetAgentId: "sante_api_latence",
          priority: "critical",
          objective:
            "Sonde les lecteurs vidéo défaillants, liste les épisodes en HTTP 503/timeout et lance la coordination de bascule miroir.",
          incidentTelemetry: {
            brokenStreams: 6,
            httpError: "503 Service Unavailable",
            affectedCluster: "VOSTFR_Primary_Edge",
          },
          fallbackConclusion:
            "6 flux principaux en erreur HTTP 503 sur le nœud VOSTFR primaire ; bascule vers les miroirs secondaires requise.",
          fallbackReasoning:
            "1. Sondage actif des flux les plus visionnés : 6 réponses 503 consécutives sur le serveur primaire.\n2. Test rapide du miroir secondaire : disponible (HTTP 200, 145ms).\n3. Escalade vers Santé API et Planning 24h pour prioriser les épisodes simulcast de la journée.",
          fallbackHandoff:
            "PANNE FLUX [P1] : 6 lecteurs primaires en 503. Miroir secondaire sain détecté (145ms). Coordination bascule immédiate demandée.",
          fallbackActions: [
            "Isolation de 6 lecteurs en erreur HTTP 503",
            "Qualification positive du nœud miroir secondaire (145ms)",
          ],
        },
      ],
      [
        {
          agentId: "sante_api_latence",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "high",
          objective:
            "Confirme que l'incident est circonscrit au CDN vidéo primaire et valide la capacité du miroir de secours.",
          incidentTelemetry: {
            primaryEdgeDown: true,
            backupEdgeLatencyMs: 148,
            backupCapacityOk: true,
          },
          fallbackConclusion:
            "Incident confirmé isolé sur le CDN primaire ; le miroir de secours dispose d'une marge de capacité suffisante (148ms).",
          fallbackReasoning:
            "1. Vérification croisée AniList/Supabase/CDN : seul le bord vidéo primaire est affecté.\n2. Contrôle de charge du miroir secondaire : 32% d'utilisation, 0 perte de paquets.\n3. Feu vert transmis au Superviseur pour activer le routage de secours.",
          fallbackHandoff:
            "MIROIR VALIDÉ : Capacité secours confirmée à 148ms. Prêt pour validation de bascule globale par le Superviseur.",
          fallbackActions: [
            "Isolement du diagnostic sur le CDN vidéo primaire",
            "Validation de charge et latence du miroir secondaire",
          ],
        },
        {
          agentId: "calendrier_24h",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "high",
          objective:
            "Identifie les épisodes simulcast diffusés dans les prochaines 6h afin qu'ils basculent en priorité absolue sur le miroir.",
          incidentTelemetry: {
            prioritySimulcasts: 4,
            windowHours: 6,
          },
          fallbackConclusion:
            "4 épisodes simulcast à forte audience identifiés dans la fenêtre 6h pour bascule prioritaire.",
          fallbackReasoning:
            "1. Croisement de la grille simulcast 24h avec la liste des 6 flux impactés.\n2. Classement par audience attendue pour éviter tout écran noir sur les nouveautés du soir.",
          fallbackHandoff:
            "LISTE PRIORITAIRE : 4 épisodes simulcast marqués P0 pour bascule miroir immédiate.",
          fallbackActions: [
            "Priorisation de 4 épisodes simulcast imminents",
            "Mise à jour de l'ordre de bascule lecteur",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "remediation",
          targetAgentId: "passerelle_publique",
          priority: "critical",
          objective:
            "Ordonne la bascule autonome sur les sources miroir vérifiées et met à jour l'état de santé lecture seule.",
          incidentTelemetry: {
            failoverExecuted: true,
            streamsRestored: 6,
            availabilityPct: 100,
          },
          fallbackConclusion:
            "Bascule miroir autonome réussie : 6/6 épisodes restaurés (disponibilité revenue à 100%).",
          fallbackReasoning:
            "1. Consensus Santé API + Planning 24h validé.\n2. Bascule ordonnée des 4 simulcasts P0 puis des 2 autres flux sur le miroir secondaire.\n3. Re-sondage immédiat : 6/6 réponses HTTP 200.",
          fallbackHandoff:
            "FLUX RESTAURÉS : 6/6 lecteurs basculés sur miroir sain (HTTP 200). Mise à jour de la synthèse stream_health.",
          fallbackActions: [
            "Exécution autonome du basculement vers le miroir secondaire",
            "Re-vérification HTTP 200 sur les 6 épisodes impactés",
          ],
        },
      ],
      [
        {
          agentId: "passerelle_publique",
          phase: "verification",
          targetAgentId: "synthese_admin",
          priority: "normal",
          objective:
            "Actualise la synthèse publique stream_health sans données techniques internes et clôt l'incident.",
          incidentTelemetry: {
            streamHealthUpdated: true,
            crisisResolved: true,
          },
          fallbackConclusion:
            "Crise Panne Lecteurs résolue : tous les lecteurs sont opérationnels et la passerelle publique est synchronisée.",
          fallbackReasoning:
            "1. Mise à jour lecture seule de stream_health après assainissement.\n2. Confirmation de la clôture à Synthèse Admin.",
          fallbackHandoff:
            "CLÔTURE LECTEURS : Disponibilité streaming 100% rétablie en autonomie complète.",
          fallbackActions: [
            "Rafraîchissement du cache public stream_health",
            "Clôture autonome de la crise lecteurs",
          ],
        },
      ],
    ],
  },
  {
    id: "vpn_ban_evasion",
    shortLabel: "Raid VPN / Ban",
    title: "Raid Multi-Comptes & Contournement de Ban via VPN",
    severity: "high",
    category: "Sécurité",
    summary:
      "Un compte suspendu tente de revenir via 6 nœuds VPN résidentiels après effacement complet du stockage navigateur.",
    autonomousDirective:
      "CRISE CONTOURNEMENT DE BAN : Un utilisateur banni enchaîne les rotations VPN et purges locales pour créer des comptes jetables. Corrélation des empreintes, blocage anti-VPN et protection du chat doivent être exécutés de façon autonome.",
    waves: [
      [
        {
          agentId: "bouclier_vpn",
          phase: "detection",
          targetAgentId: "moderation_securite",
          priority: "critical",
          objective:
            "Détecte la corrélation d'empreinte matérielle malgré 6 rotations d'IP VPN et purge localStorage.",
          incidentTelemetry: {
            vpnRotations: 6,
            localStorageCleared: true,
            fingerprintMatchPct: 97,
          },
          fallbackConclusion:
            "Contournement identifié à 97% : même signature WebGL/Canvas détectée derrière 6 IP VPN différentes après purge locale.",
          fallbackReasoning:
            "1. Comparaison du hash d'empreinte serveur avec le registre Ban Shield.\n2. Correspondance à 97% malgré le changement d'IP VPN et l'absence de localStorage.\n3. Escalade vers Modération IA et Audit & Failles pour verrouillage synchronisé.",
          fallbackHandoff:
            "CONTOURNEMENT VPN DÉTECTÉ : Match empreinte 97% sur 6 IP rotatives. Blocage multi-comptes immédiat requis.",
          fallbackActions: [
            "Corrélation d'empreinte résistante à la purge localStorage",
            "Marquage des 6 nœuds VPN utilisés dans le raid",
          ],
        },
      ],
      [
        {
          agentId: "moderation_securite",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "critical",
          objective:
            "Verrouille les comptes jetables liés au raid et applique l'écran de suspension unifié sans toucher aux comptes légitimes.",
          incidentTelemetry: {
            altAccountsSuspended: 3,
            falsePositives: 0,
          },
          fallbackConclusion:
            "3 comptes jetables suspendus automatiquement avec application du bouclier IP + empreinte unifié.",
          fallbackReasoning:
            "1. Recoupement horaire et signature d'appareil sur les 3 comptes créés en 8 minutes.\n2. Application de la suspension unifiée Nocturia et mise en quarantaine des messages.",
          fallbackHandoff:
            "RAID STOPPÉ : 3 comptes jetables verrouillés, 0 faux positif. Validation Superviseur demandée.",
          fallbackActions: [
            "Suspension coordonnée de 3 comptes jetables",
            "Mise en quarantaine préventive des spams émis",
          ],
        },
        {
          agentId: "audit_failles",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "high",
          objective:
            "Vérifie l'étanchéité de la détection côté serveur (cookies HttpOnly + empreinte) contre le vidage du cache local.",
          incidentTelemetry: {
            serverPersistenceChecked: true,
            evasionSurfaceClosed: true,
          },
          fallbackConclusion:
            "Persistance serveur vérifiée : la suppression du stockage local ne permet plus de contourner la suspension.",
          fallbackReasoning:
            "1. Contrôle du flux d'authentification et de la vérification Ban Shield côté serveur.\n2. Confirmation que l'empreinte et la corrélation IP/ASN restent évaluées avant tout rendu d'accès.",
          fallbackHandoff:
            "PERSISTANCE VÉRIFIÉE : Le blocage serveur résiste au vidage localStorage et aux rotations VPN.",
          fallbackActions: [
            "Vérification de la persistance Ban Shield côté serveur",
            "Enregistrement de la signature du raid dans l'audit",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "remediation",
          targetAgentId: "synthese_admin",
          priority: "high",
          objective:
            "Consolide les preuves, valide l'absence de faux positifs et clôt le raid VPN de manière autonome.",
          incidentTelemetry: {
            raidNeutralized: true,
            legitimateUsersImpacted: 0,
          },
          fallbackConclusion:
            "Raid multi-comptes VPN entièrement neutralisé par les agents avec 0 impact sur les utilisateurs légitimes.",
          fallbackReasoning:
            "1. Double validation Bouclier VPN + Modération IA : correspondance > 95% exigée respectée.\n2. Clôture autonome et rapport transmis à Synthèse Admin.",
          fallbackHandoff:
            "RAID NEUTRALISÉ : 3 comptes jetables bloqués, 6 nœuds VPN filtrés, 0 faux positif.",
          fallbackActions: [
            "Arbitrage anti-faux-positif validé (seuil >= 95%)",
            "Clôture autonome du raid multi-comptes",
          ],
        },
      ],
    ],
  },
  {
    id: "catalog_corruption",
    shortLabel: "Corruption Cat.",
    title: "Corruption Catalogue, Doublons & Affiches Cassées",
    severity: "high",
    category: "Catalogue",
    summary:
      "Désynchronisation amont créant 18 fiches en double, des numéros d'épisodes décalés et des couvertures cassées.",
    autonomousDirective:
      "CRISE CATALOGUE : Une désynchronisation amont a généré des doublons de saisons, des synopsis tronqués et des affiches HS. Dédoublonnez, réparez les métadonnées/visuels et garantissez la cohérence SEO en autonomie totale.",
    waves: [
      [
        {
          agentId: "dedoublonnage_catalogue",
          phase: "detection",
          targetAgentId: "metadonnees_synopsis",
          priority: "high",
          objective:
            "Détecte les 18 fiches en double et les décalages de numérotation d'épisodes puis distribue les correctifs à Métadonnées et Qualité Visuels.",
          incidentTelemetry: {
            duplicateEntries: 18,
            misalignedEpisodes: 7,
            brokenCovers: 5,
          },
          fallbackConclusion:
            "18 doublons AniList/HeiwaStream, 7 décalages d'épisodes et 5 couvertures cassées isolés dans un lot de réparation.",
          fallbackReasoning:
            "1. Comparaison des clés canoniques AniList ID et titres Romaji normalisés.\n2. Identification de 18 doublons de saisons fusionnées et 5 URL d'images en erreur 404.\n3. Dispatch parallèle vers Métadonnées & Synopsis et Qualité Visuels.",
          fallbackHandoff:
            "ANOMALIE CATALOGUE : 18 doublons prêts à fusionner, 7 numérotations à réaligner et 5 affiches HD à remplacer.",
          fallbackActions: [
            "Cartographie complète des 18 doublons catalogue",
            "Réalignement canonique des 7 épisodes décalés",
          ],
        },
      ],
      [
        {
          agentId: "metadonnees_synopsis",
          phase: "containment",
          targetAgentId: "seo_indexation",
          priority: "high",
          objective:
            "Fusionne les métadonnées canoniques, régénère les synopsis FR propres sans spoilers et transmet au pôle SEO.",
          incidentTelemetry: {
            mergedCards: 18,
            cleanSummariesGenerated: 18,
          },
          fallbackConclusion:
            "18 fiches fusionnées avec genres normalisés et synopsis FR garantis sans spoilers.",
          fallbackReasoning:
            "1. Fusion sur l'ID canonique AniList le plus complet.\n2. Réécriture propre des résumés tronqués et contrôle de cohérence des tags.",
          fallbackHandoff:
            "MÉTADONNÉES RÉPARÉES : 18 fiches consolidées prêtes pour mise à jour des URL canoniques SEO.",
          fallbackActions: [
            "Fusion sans perte des 18 fiches dupliquées",
            "Normalisation des genres et synopsis FR",
          ],
        },
        {
          agentId: "qualite_visuelle",
          phase: "containment",
          targetAgentId: "seo_indexation",
          priority: "high",
          objective: "Remplace les 5 affiches/bannières en erreur 404 par des visuels HD vérifiés.",
          incidentTelemetry: {
            coversReplaced: 5,
            hdIntegrityPct: 100,
          },
          fallbackConclusion:
            "5 couvertures HD de repli validées (HTTP 200) : intégrité visuelle du catalogue revenue à 100%.",
          fallbackReasoning:
            "1. Re-vérification des 5 URL 404 signalées.\n2. Sélection autonome des couvertures HD officielles de secours et contrôle du ratio d'aspect.",
          fallbackHandoff:
            "VISUELS RÉPARÉS : 5/5 affiches HD restaurées, zéro image cassée dans le catalogue.",
          fallbackActions: [
            "Remplacement autonome de 5 couvertures cassées",
            "Vérification HTTP 200 et résolution HD sur l'ensemble du lot",
          ],
        },
      ],
      [
        {
          agentId: "seo_indexation",
          phase: "remediation",
          targetAgentId: "superviseur_blocages",
          priority: "normal",
          objective:
            "Met à jour les balises canoniques des fiches fusionnées afin d'éviter toute duplication d'indexation Google.",
          incidentTelemetry: {
            canonicalUrlsFixed: 18,
            sitemapClean: true,
          },
          fallbackConclusion:
            "18 URL canoniques réalignées dans le sitemap Nocturia ; aucun lien orphelin détecté.",
          fallbackReasoning:
            "1. Suppression des doublons du sitemap et alignement des balises OpenGraph/canoniques.\n2. Remontée au Superviseur pour validation finale.",
          fallbackHandoff: "SEO ALIGNÉ : 18 fiches canoniques propres, sitemap cohérent.",
          fallbackActions: [
            "Nettoyage des 18 doublons dans le sitemap",
            "Alignement des balises canoniques et OpenGraph",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "verification",
          targetAgentId: "synthese_admin",
          priority: "normal",
          objective: "Audite l'intégrité globale post-réparation et clôt l'incident Catalogue.",
          incidentTelemetry: {
            catalogIntegrityPct: 100,
            crisisResolved: true,
          },
          fallbackConclusion:
            "Crise Corruption Catalogue résolue : 18 doublons fusionnés, 5 affiches réparées et SEO aligné à 100%.",
          fallbackReasoning:
            "1. Validation croisée Dédoublonnage + Métadonnées + Qualité Visuelle + SEO.\n2. Aucune anomalie résiduelle ; clôture autonome enregistrée.",
          fallbackHandoff: "CLÔTURE CATALOGUE : Intégrité 100% rétablie par le réseau d'agents.",
          fallbackActions: [
            "Validation croisée de l'intégrité du catalogue (100%)",
            "Clôture autonome de la crise catalogue",
          ],
        },
      ],
    ],
  },
  {
    id: "spoiler_leak",
    shortLabel: "Fuite Spoilers",
    title: "Fuite Massive de Spoilers sur Épisodes < 24h",
    severity: "high",
    category: "Catalogue",
    summary:
      "Des descriptions brutes révélant des retournements majeurs d'épisodes sortis aujourd'hui menacent les recommandations et l'IA publique.",
    autonomousDirective:
      "CRISE ANTI-SPOILER : Des révélations majeures d'épisodes sortis depuis moins de 24h ont été détectées dans le flux entrant. Bloquez la diffusion, reformulez sans spoilers et purgez le cache de la Passerelle IA de façon autonome.",
    waves: [
      [
        {
          agentId: "anti_spoiler",
          phase: "detection",
          targetAgentId: "metadonnees_synopsis",
          priority: "critical",
          objective:
            "Intercepte les synopsis/recommandations contenant des révélations d'intrigue récentes (< 24h) avant toute diffusion publique.",
          incidentTelemetry: {
            spoilersFlagged: 9,
            episodeAgeHours: 6,
            publicExposureBlocked: true,
          },
          fallbackConclusion:
            "9 segments spoilers majeurs interceptés sur des épisodes sortis il y a 6h avant leur publication.",
          fallbackReasoning:
            "1. Scan sémantique des synopsis fraîchement importés : détection de mots-clés critiques (fin d'arc, disparition personnage principal).\n2. Mise en quarantaine immédiate avant mise en cache Passerelle.\n3. Envoi parallèle vers Métadonnées et Localisation FR pour reformulation neutre.",
          fallbackHandoff:
            "QUARANTAINE SPOILER : 9 extraits bloqués avant diffusion publique. Reformulation neutre demandée.",
          fallbackActions: [
            "Mise en quarantaine de 9 descriptions contenant des spoilers",
            "Gel préventif de la mise en cache publique",
          ],
        },
      ],
      [
        {
          agentId: "metadonnees_synopsis",
          phase: "containment",
          targetAgentId: "recommandation_notif",
          priority: "high",
          objective:
            "Réécrit les 9 résumés en version teaser sans divulgâchage et transmet au moteur de recommandation.",
          incidentTelemetry: {
            rewrittenCount: 9,
            spoilerScoreAfter: 0,
          },
          fallbackConclusion:
            "9 synopsis réécrits en format teaser neutre (score spoiler ramené à 0%).",
          fallbackReasoning:
            "1. Remplacement des révélations de fin d'épisode par le contexte d'ouverture sans spoil.\n2. Transmission vers Recommandation & Notification.",
          fallbackHandoff:
            "TEXTES ASSAINIS : 9 résumés sans spoiler prêts pour les cartes de recommandation.",
          fallbackActions: ["Réécriture autonome de 9 synopsis en format teaser sans spoil"],
        },
        {
          agentId: "traduction_fr",
          phase: "containment",
          targetAgentId: "recommandation_notif",
          priority: "high",
          objective:
            "Vérifie les titres d'épisodes traduits en français afin de neutraliser les titres trop explicites.",
          incidentTelemetry: {
            titlesChecked: 14,
            titlesNeutralized: 2,
          },
          fallbackConclusion:
            "14 titres d'épisodes vérifiés : 2 titres trop révélateurs remplacés par une formulation FR neutre.",
          fallbackReasoning:
            "1. Contrôle linguistique FR des titres d'épisodes simulcast.\n2. Neutralisation de 2 titres contenant un retournement clé.",
          fallbackHandoff:
            "LOCALISATION PROPRE : Titres FR vérifiés et neutralisés contre les spoilers.",
          fallbackActions: ["Neutralisation de 2 titres d'épisodes révélateurs en français"],
        },
      ],
      [
        {
          agentId: "passerelle_publique",
          phase: "verification",
          targetAgentId: "synthese_admin",
          priority: "high",
          objective:
            "Purge les entrées à risque, recharge les synthèses assainies en lecture seule et valide l'absence totale de spoilers.",
          incidentTelemetry: {
            publicCacheRefreshed: true,
            spoilersRemaining: 0,
          },
          fallbackConclusion:
            "Crise Fuite Spoilers résolue : cache Passerelle IA purgé et rechargé avec 0 spoiler détecté.",
          fallbackReasoning:
            "1. Re-vérification finale des synthèses publiques (spoiler_free_brief).\n2. Confirmation d'exposition zéro à Synthèse Admin.",
          fallbackHandoff: "CLÔTURE ANTI-SPOILER : Diffusion publique 100% propre et sécurisée.",
          fallbackActions: [
            "Purge et rafraîchissement du cache lecture seule Passerelle",
            "Confirmation finale : 0 spoiler exposé aux utilisateurs",
          ],
        },
      ],
    ],
  },
  {
    id: "seo_deindexation",
    shortLabel: "Crise SEO",
    title: "Alerte Désindexation Google & Anomalie Sitemap",
    severity: "medium",
    category: "Catalogue",
    summary:
      "Balises og:title génériques détectées, URL non canoniques dans le sitemap et chute du taux de crawl.",
    autonomousDirective:
      "CRISE SEO & INDEXATION : Des balises titres/OpenGraph incohérentes et des URL non canoniques menacent le référencement de Nocturia sur Google. Corrigez les métadonnées, nettoyez le sitemap et vérifiez la conformité SEO en autonomie.",
    waves: [
      [
        {
          agentId: "seo_indexation",
          phase: "detection",
          targetAgentId: "traduction_fr",
          priority: "high",
          objective:
            "Audite les balises title/meta/og:site_name et la validité XML du sitemap Nocturia, puis signale les pages en anomalie.",
          incidentTelemetry: {
            nonCanonicalUrls: 11,
            missingOgTags: 4,
            brandConsistency: "CHECK_REQUIRED",
          },
          fallbackConclusion:
            "11 URL non canoniques et 4 pages avec balises OpenGraph incomplètes détectées dans l'audit SEO.",
          fallbackReasoning:
            "1. Contrôle de robots.txt, sitemap.xml et balises meta canoniques Nocturia.\n2. Détection de 11 entrées redondantes et 4 titres incomplets.\n3. Coordination avec Localisation FR et Dédoublonnage Catalogue.",
          fallbackHandoff:
            "ALERTE SEO : 11 URL à canoniser et 4 titres/meta FR à harmoniser sous la marque Nocturia.",
          fallbackActions: [
            "Audit complet sitemap.xml + robots.txt + balises OpenGraph",
            "Isolation de 11 URL non canoniques et 4 meta incomplètes",
          ],
        },
      ],
      [
        {
          agentId: "traduction_fr",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "normal",
          objective:
            "Harmonise les 4 titres et descriptions SEO en français cohérent avec l'identité Nocturia.",
          incidentTelemetry: {
            titlesNormalized: 4,
            brandName: "Nocturia",
          },
          fallbackConclusion:
            "4 titres et meta descriptions harmonisés en français propre sous la marque officielle Nocturia.",
          fallbackReasoning:
            "1. Uniformisation du format « Titre · Nocturia » sans troncature > 60 caractères.\n2. Validation de la longueur optimale des meta descriptions (140–155 car.).",
          fallbackHandoff: "BALISES FR PRÊTES : 4 pages mises en conformité SEO Nocturia.",
          fallbackActions: ["Uniformisation de 4 balises title et meta description FR"],
        },
        {
          agentId: "dedoublonnage_catalogue",
          phase: "containment",
          targetAgentId: "superviseur_blocages",
          priority: "normal",
          objective:
            "Supprime les 11 routes dupliquées du flux sitemap pour concentrer le budget de crawl Google.",
          incidentTelemetry: {
            urlsCleaned: 11,
            crawlBudgetOptimized: true,
          },
          fallbackConclusion:
            "11 routes dupliquées retirées du sitemap : 100% des entrées pointent vers des URL canoniques HTTP 200.",
          fallbackReasoning:
            "1. Dédoublonnage des slugs alternatifs pointant vers le même animé.\n2. Confirmation que chaque entrée sitemap répond HTTP 200.",
          fallbackHandoff: "SITEMAP NETTOYÉ : 11 doublons retirés, budget de crawl optimisé.",
          fallbackActions: [
            "Suppression de 11 URL dupliquées du sitemap",
            "Vérification HTTP 200 sur les routes canoniques",
          ],
        },
      ],
      [
        {
          agentId: "superviseur_blocages",
          phase: "verification",
          targetAgentId: "synthese_admin",
          priority: "normal",
          objective:
            "Valide le score de conformité SEO post-correction et transmet le compte-rendu final.",
          incidentTelemetry: {
            seoCompliancePct: 100,
            crisisResolved: true,
          },
          fallbackConclusion:
            "Crise SEO résolue de façon autonome : balises Nocturia conformes à 100% et sitemap propre prêt pour réindexation.",
          fallbackReasoning:
            "1. Contrôle croisé Localisation FR + Dédoublonnage Catalogue.\n2. Confirmation d'absence de balise tierce ou d'URL cassée ; clôture de l'incident.",
          fallbackHandoff:
            "CLÔTURE SEO : Conformité 100% rétablie et prête pour le prochain passage Googlebot.",
          fallbackActions: [
            "Contrôle final des balises canoniques et OpenGraph Nocturia",
            "Clôture autonome de l'alerte SEO",
          ],
        },
      ],
    ],
  },
];

export const CRISIS_SCENARIO_MAP: Record<CrisisScenarioId, CrisisScenarioDefinition> =
  Object.fromEntries(CRISIS_SCENARIOS.map((c) => [c.id, c])) as Record<
    CrisisScenarioId,
    CrisisScenarioDefinition
  >;

export function isValidCrisisScenarioId(value: string): value is CrisisScenarioId {
  return Object.prototype.hasOwnProperty.call(CRISIS_SCENARIO_MAP, value);
}

export function getCrisisScenario(id: CrisisScenarioId): CrisisScenarioDefinition {
  return CRISIS_SCENARIO_MAP[id];
}
