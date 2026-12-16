import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Compass, Gamepad2, MessageSquare, Wrench } from "lucide-react";
import arcadeImg from "@/assets/images/nocturia_arcade_banner_1797425828041.jpg";
import atelierImg from "@/assets/images/nocturia_studio_atelier_1797425830122.jpg";
import communityImg from "@/assets/images/nocturia_community_lounge_1797425827246.jpg";
import observatoryImg from "@/assets/images/nocturia_ai_observatory_1797425825910.jpg";

const SPACES = [
  {
    to: "/jeux" as const,
    tag: "Arcade",
    title: "Mini-Jeux & Quiz",
    desc: "Blind test musical, quiz animé, bingo saisonnier et défi quotidien.",
    image: arcadeImg,
    icon: Gamepad2,
  },
  {
    to: "/outils" as const,
    tag: "Atelier",
    title: "Outils & Tier List",
    desc: "Roue du hasard, tier lists personnalisées, comparateur et dossiers.",
    image: atelierImg,
    icon: Wrench,
  },
  {
    to: "/communaute" as const,
    tag: "Communauté",
    title: "Actus & Affinités",
    desc: "Rejoins le salon Discord, compare tes goûts et découvre les avis.",
    image: communityImg,
    icon: MessageSquare,
  },
  {
    to: "/ia" as const,
    tag: "Conseil",
    title: "Observatoire IA",
    desc: "Recommandations ciblées selon ton humeur, tes genres et ta liste.",
    image: observatoryImg,
    icon: Compass,
  },
] as const;

export function HomeSiteSpaces() {
  return (
    <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
      <div className="mb-5 flex items-end justify-between border-t border-white/[0.08] pt-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
            Explorer Nocturia
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium tracking-tight text-foreground lg:text-[28px]">
            Les autres salles du site
          </h2>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SPACES.map(({ to, tag, title, desc, image, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            {...(to === "/outils" ? { search: { tab: undefined } } : {})}
            className="group relative flex min-h-[220px] flex-col justify-end overflow-hidden rounded-2xl border border-white/[0.1] bg-surface p-5 transition-colors hover:border-primary/45"
          >
            <img
              src={image}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-500 group-hover:scale-105 group-hover:opacity-70"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08080c] via-[#08080c]/70 to-transparent" />
            <div className="relative z-10">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-black/55 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-foreground/90">
                <Icon className="h-3 w-3 text-primary" />
                {tag}
              </div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-medium text-foreground group-hover:text-primary">
                  {title}
                </h3>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {desc}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
