import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Flag, Mail, Scale, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";

export const Route = createFileRoute("/cgu")({
  head: () => ({
    meta: [
      { title: "Conditions d'utilisation — Nocturia" },
      {
        name: "description",
        content:
          "Conditions d'utilisation, règles communautaires et procédure de signalement de Nocturia.",
      },
      { property: "og:title", content: "Conditions d'utilisation — Nocturia" },
      {
        property: "og:description",
        content: "Règles d'utilisation et de signalement du projet communautaire Nocturia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Cgu,
});

const sections = [
  {
    icon: Scale,
    title: "1. Objet du service",
    paragraphs: [
      "Les présentes conditions générales d'utilisation définissent les règles d'accès et d'utilisation du site communautaire Nocturia. En consultant ou en utilisant Nocturia, tu acceptes ces règles ainsi que les mentions légales du service.",
      "Nocturia est un projet indépendant, gratuit et non commercial. Il permet de consulter des informations sur des animés, d'organiser une page d'accueil et de gérer des préférences d'affichage. Il ne propose ni la vente d'accès à du contenu, ni la diffusion commerciale d'animés.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "2. Accès et utilisation",
    paragraphs: [
      "L'accès au site peut être libre, sans création de compte, ou conditionné aux modes de connexion proposés par l'interface. Tu dois utiliser un navigateur et un équipement compatibles avec les fonctions disponibles.",
      "Tu t'interdis toute tentative d'entraver le fonctionnement du service, de sonder l'infrastructure, d'automatiser des requêtes à grande échelle ou de masquer l'origine du trafic. Les préférences sont enregistrées localement dans ton navigateur et ne doivent pas être modifiées dans l'intention de nuire à l'expérience des autres utilisateurs.",
      "Les données catalogue sont récupérées auprès de services publics comme AniList. Leur disponibilité et leurs caractéristiques techniques peuvent évoluer indépendamment de Nocturia.",
    ],
  },
  {
    icon: Users,
    title: "3. Comportement communautaire",
    paragraphs: [
      "Nocturia accueille les échanges, mais la réputation du projet repose sur le respect. Lors de tes interactions avec le projet, ses espaces ou ses contributeurs, tu ne dois pas commettre de harcèlement, de menaces, de discrimination, d'incitation à la violence, d'exploitation sexuelle ou de promotion de comportements illicites.",
      "Il est également interdit de tenter de porter atteinte aux droits d'autrui, de diffuser des contenus illicites, de usurper l'identité de Nocturia ou de ses membres, ou de perturber la discussion par des injections de spam.",
      "L'équipe de maintenance peut moderer ou supprimer toute contribution ou tout signalement contraire à ces règles, sans que cela puisse donner lieu à une indemnisation.",
    ],
  },
  {
    icon: AlertTriangle,
    title: "4. Limitation de responsabilité",
    paragraphs: [
      "Nocturia est fourni « en l'état », sans garantie de disponibilité, d'exactitude, de continuité ou d'adéquation à un usage particulier. Les informations, liens, visuels et notes sont communiqués à titre informatif et peuvent être incomplets ou temporairement indisponibles.",
      "Les bandes-annonces intégrées sont hébergées et contrôlées par YouTube ou Dailymotion. Nocturia ne contrôle pas ces services et ne peut être tenu responsable de leur disponibilité, de leur contenu, de leurs règles techniques ou de l'utilisation de données par ces plateformes.",
      "Dans la limite permise par la loi applicable, l'équipe du projet ne saurait être tenue responsable des préjudices directs ou indirects résultant de l'utilisation du site, de l'indisponibilité d'une API externe ou d'un lien vers un service tiers.",
    ],
  },
];

function Cgu() {
  return (
    <div className="pb-10">
      <PageHeader eyebrow="Cadre d'utilisation" title="Conditions d'utilisation">
        Les règles qui permettent à Nocturia de rester un espace communautaire fiable, respectueux
        et non commercial.
      </PageHeader>

      <div className="mx-auto max-w-4xl space-y-5 px-5 sm:px-10">
        <section className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Nocturia</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Conditions générales d'utilisation
              </p>
            </div>
            <p className="text-xs text-muted-foreground">Version du 29 novembre 2026</p>
          </div>
          <p className="mt-5 text-sm leading-7 text-muted-foreground">
            Ces conditions s'appliquent à toutes les personnes qui consultent Nocturia. Elles
            peuvent être ajustées afin de tenir compte de l'évolution du projet ou des obligations
            applicables.
          </p>
        </section>

        {sections.map(({ icon: Icon, title, paragraphs }) => (
          <section key={title} className="glass rounded-3xl p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="pt-1.5 text-xl font-bold tracking-tight">{title}</h2>
            </div>
            <div className="mt-5 space-y-4 text-sm leading-7 text-muted-foreground">
              {paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}

        <section className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
              <Flag className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold tracking-tight">5. Signalement et procédure DMCA</h2>
              <div className="mt-4 space-y-4 text-sm leading-7 text-muted-foreground">
                <p>
                  Toute demande relative à une infringement de droit d'auteur, à un contenu tiers, à
                  une menace pour la sécurité ou à une autre violation doit être adressée à :
                </p>
                <a
                  href="mailto:nocturia.contact.professionel@gmail.com?subject=Signalement%20DMCA%20Nocturia"
                  className="inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:brightness-110"
                >
                  nocturia.contact.professionel@gmail.com
                </a>
                <p>
                  Pour permettre l'examen de la demande, celle-ci doit dans la mesure du possible
                  indiquer l'URL concernée, la nature précise de la demande, les éléments justifiant
                  ton autorisation ou ton intérêt à agir, ainsi que l'adresse de contact du
                  requérant. Un signalement complet peut être traité plus rapidement.
                </p>
                <p>
                  L'équipe examine les signalements, demande des précisions lorsque cela est
                  nécessaire et prend, dans les limites de ses moyens, les mesures appropriées. Les
                  demandes abusives, manifestement frauduleuses ou hors sujet ne peuvent donner lieu
                  à une intervention.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold tracking-tight">6. Contact et droit applicable</h2>
              <p className="mt-4 text-sm leading-7 text-muted-foreground">
                Pour toute question relative aux présentes conditions, utilise l'adresse{" "}
                <a
                  href="mailto:nocturia.contact.professionel@gmail.com"
                  className="font-semibold text-primary hover:text-foreground"
                >
                  nocturia.contact.professionel@gmail.com
                </a>
                . Les règles applicables sont celles du pays dans lequel l'équipe du projet est
                établie, sous réserve des droits impératifs prévus par la loi.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
