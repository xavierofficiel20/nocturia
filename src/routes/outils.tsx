import { lazy, Suspense, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Layers, Music2, ScanSearch, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

const SceneFinderTool = lazy(() =>
  import("@/components/nocturia/tools/SceneFinderTool").then((m) => ({
    default: m.SceneFinderTool,
  })),
);
const OpEdJukeboxTool = lazy(() =>
  import("@/components/nocturia/tools/OpEdJukeboxTool").then((m) => ({
    default: m.OpEdJukeboxTool,
  })),
);
const EncyclopediaTool = lazy(() =>
  import("@/components/nocturia/tools/EncyclopediaTool").then((m) => ({
    default: m.EncyclopediaTool,
  })),
);
const TierListTool = lazy(() =>
  import("@/components/nocturia/tools/TierListTool").then((m) => ({
    default: m.TierListTool,
  })),
);
const RouletteAndPlannerTool = lazy(() =>
  import("@/components/nocturia/tools/RouletteAndPlannerTool").then((m) => ({
    default: m.RouletteAndPlannerTool,
  })),
);

type StudioTab = "scene" | "jukebox" | "encyclopedie" | "tierlist" | "roue";

const STUDIO_TABS: Array<{
  id: StudioTab;
  label: string;
  short: string;
  icon: typeof ScanSearch;
}> = [
  { id: "scene", label: "Retrouver une scène", short: "Scène", icon: ScanSearch },
  { id: "jukebox", label: "Génériques & OST", short: "Musiques", icon: Music2 },
  { id: "encyclopedie", label: "Personnages & Actus", short: "Dossiers", icon: BookOpen },
  { id: "tierlist", label: "Tier List", short: "Tier List", icon: Layers },
  { id: "roue", label: "Roue & Marathon", short: "Roue", icon: Sparkles },
];

function resolveTabParam(raw: unknown): StudioTab | undefined {
  if (typeof raw !== "string") return undefined;
  const key = raw.trim().toLowerCase();
  if (
    key === "scene" ||
    key === "jukebox" ||
    key === "encyclopedie" ||
    key === "tierlist" ||
    key === "roue"
  ) {
    return key;
  }
  if (key === "actus" || key === "studios") return "encyclopedie";
  if (key === "planificateur" || key === "calendrier" || key === "import") return "roue";
  if (key === "index") return "scene";
  return undefined;
}

interface OutilsSearch {
  tab?: StudioTab | undefined;
  tier?: string | undefined;
}

export const Route = createFileRoute("/outils")({
  validateSearch: (s: Record<string, unknown>): OutilsSearch => {
    const out: OutilsSearch = {};
    const resolved = resolveTabParam(s["tab"]);
    if (resolved) out.tab = resolved;
    if (typeof s["tier"] === "string" && s["tier"].trim().length > 0 && s["tier"].length <= 8192) {
      out.tier = s["tier"].trim();
    }
    return out;
  },
  head: () =>
    buildPublicPageHead({
      title: "Atelier & Outils Animés (Scène, OST, Tier List) — Nocturia",
      description:
        "Retrouve un animé depuis une capture d'écran, écoute les génériques et OST, explore les personnages ou crée ta Tier List sur Nocturia.",
      path: "/outils",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Atelier & Outils", path: "/outils" },
      ],
    }),
  component: OutilsPage,
});

function ToolSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-44 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.025]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]"
          />
        ))}
      </div>
    </div>
  );
}

function OutilsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [activeTab, setActiveTab] = useState<StudioTab>(search.tab ?? "scene");

  useEffect(() => {
    if (search.tab) setActiveTab(search.tab);
  }, [search.tab]);

  const selectTab = (tab: StudioTab) => {
    setActiveTab(tab);
    void navigate({ search: { tab }, replace: true });
  };

  return (
    <div className="pb-16">
      <PageHeader eyebrow="Atelier" title="Vos outils animé">
        Retrouvez un animé à partir d&apos;une image, écoutez des génériques, parcourez les
        actualités, classez vos coups de cœur ou organisez votre prochaine série.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Barre de navigation segmentée sobre et lisible */}
        <div
          role="tablist"
          aria-label="Outils de l'Atelier"
          className="mb-8 flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] no-scrollbar"
        >
          {STUDIO_TABS.map(({ id, label, short, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => selectTab(id)}
                className={cn(
                  "relative inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap px-4 text-xs font-medium transition-colors sm:text-[13.5px]",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground/85",
                )}
              >
                <Icon
                  className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "text-current/70")}
                />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-primary"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Espace actif chargé à la demande */}
        <Suspense fallback={<ToolSkeleton />}>
          {activeTab === "scene" && <SceneFinderTool />}
          {activeTab === "jukebox" && <OpEdJukeboxTool />}
          {activeTab === "encyclopedie" && <EncyclopediaTool />}
          {activeTab === "tierlist" && (
            <TierListTool
              sharedTierToken={search.tier}
              onClearSharedTier={() =>
                void navigate({ search: { tab: "tierlist" }, replace: true })
              }
            />
          )}
          {activeTab === "roue" && <RouletteAndPlannerTool />}
        </Suspense>
      </div>
    </div>
  );
}
