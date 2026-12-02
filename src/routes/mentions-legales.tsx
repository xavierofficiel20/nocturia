import { createFileRoute } from "@tanstack/react-router";
import { Database, Film, Mail, Server, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";

export const Route = createFileRoute("/mentions-legales")({
  head: () => ({
    meta: [
      { title: "Mentions légales — Nocturia" },
      {
        name: "description",
        content:
          "Mentions légales, hébergement, propriété intellectuelle et contact du projet communautaire Nocturia.",
      },
      { property: "og:title", content: "Mentions légales — Nocturia" },
      {
        property: "og:description",
        content: "Informations légales relatives au projet indépendant Nocturia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MentionsLegales,
});

const sections = [
  {
    icon: Sparkles,
    title: "Présentation du projet",
    content: [
      "Nocturia est un projet communautaire indépendant consacré à la découverte et au suivi d'animés. Il propose une interface de catalogue, des sélections de saison, des classements, une liste personnelle de démonstration ainsi que des fiches descriptives.",
      "Le service est fourni à titre gratuit et non commercial. Nocturia n'est ni une plateforme de streaming officielle, ni un service de production, de diffusion ou de commercialisation d'animés.",
      "Le projet est conçu et maintenu par une équipe de contributeurs. La présentation visuelle, les textes de l'interface et les fonctionnalités applicatives sont conçus dans un but communautaire et non commercial.",
    ],
  },
  {
    icon: Server,
    title: "Hébergement",
    content: [
      "L'hébergement technique de la version publique du site est assuré par le prestataire d'infrastructure cloud utilisé pour son déploiement. Les éléments techniques liés à cet hébergement peuvent être communiqués à toute personne qui en fait la demande via l'adresse de contact officielle.",
      "Le projet ne dispose pas d'un service d'hébergement de contenus vidéo. Les pages sont servies à partir de l'infrastructure de déploiement du site et les informations catalogue sont récupérées auprès d'API publiques.",
      "L'adresse de contact officielle pour toute demande relative à l'hébergement est : nocturia.contact.professionel@gmail.com.",
    ],
  },
  {
    icon: Database,
    title: "Propriété intellectuelle et sources",
    content: [
      "Les métadonnées relatives aux animés — notamment les titres, synopsis, genres, dates, visuels de couverture, bannières, notes et liens de bande-annonce — proviennent d'API publiques comme AniList. Elles restent la propriété de leurs détenteurs respectifs et ne sont utilisées qu'à des fins d'information et de présentation.",
      "Les logos, noms d'animés, visuels de couverture et autres éléments liés aux œuvres restent la propriété de leurs ayants droit. Aucune assertion de propriété n'est formulée sur ces contenus.",
      "Aucun fichier vidéo d'un animé n'est hébergé sur les serveurs de Nocturia. Lorsque le site affiche une bande-annonce, celle-ci est intégrée depuis YouTube ou Dailymotion dans un cadre tiers et reste soumise aux conditions de ces plateformes.",
    ],
  },
  {
    icon: Film,
    title: "Contenus de l'interface",
    content: [
      "Les textes rédigés pour Nocturia, les choix graphismes, les icônes, l'organisation de l'interface et le code du projet sont protégés par le droit de la propriété intellectuelle. Ils peuvent être consultés et réutilisés dans le respect de leur licence.",
      "Toute reproduction non autorisée, représentation publique ou adaptation de ces éléments sans autorisation préalable est interdite, sauf disposition légale contraire.",
    ],
  },
];

function MentionsLegales() {
  return (
    <div className="pb-10">
      <PageHeader eyebrow="Informations légales" title="Mentions légales">
        Les informations relatives au projet, à son hébergement et à l'utilisation des contenus
        externes.
      </PageHeader>

      <div className="mx-auto max-w-4xl space-y-5 px-5 sm:px-10">
        <section className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Nocturia</p>
              <p className="mt-1 text-sm text-muted-foreground">Projet communautaire indépendant</p>
            </div>
            <p className="text-xs text-muted-foreground">Mise à jour : 29 novembre 2026</p>
          </div>
          <p className="mt-5 text-sm leading-7 text-muted-foreground">
            La présente page décrit l'identité éditoriale, l'hébergement, les sources de données et
            la politique de propriété intellectuelle du service. L'utilisation du site est également
            régie par les conditions générales d'utilisation.
          </p>
        </section>

        {sections.map(({ icon: Icon, title, content }) => (
          <section key={title} className="glass rounded-3xl p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="pt-1.5 text-xl font-bold tracking-tight">{title}</h2>
            </div>
            <div className="mt-5 space-y-4 text-sm leading-7 text-muted-foreground">
              {content.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}

        <section className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold tracking-tight">Contact officiel</h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                Pour toute question relative au projet, à l'hébergement, aux métadonnées, à la
                propriété intellectuelle ou à un signalement, utilise l'adresse suivante :
              </p>
              <a
                href="mailto:nocturia.contact.professionel@gmail.com"
                className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:brightness-110"
              >
                nocturia.contact.professionel@gmail.com
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
