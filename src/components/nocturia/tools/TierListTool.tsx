import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Download,
  Image as ImageIcon,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { browseQuery, titleOf } from "@/lib/anilist";
import { useProfile } from "@/lib/profiles";
import { decodeTierListShare, encodeTierListShare } from "@/lib/nocturia-share";
import {
  addTierItem,
  createDefaultTiers,
  moveTierItem,
  removeTierItem,
  type TierItem,
  type TierKey,
  type TierRow,
} from "@/lib/nocturia-tools";
import { cn } from "@/lib/utils";

const TIER_STORAGE_KEY = "nocturia:tierlist:v1";
const TIER_KEYS: TierKey[] = ["S", "A", "B", "C", "D"];

export function TierListTool({
  sharedTierToken,
  onClearSharedTier,
}: {
  sharedTierToken?: string | undefined;
  onClearSharedTier?: () => void;
}) {
  const { activeProfile, watchList } = useProfile();
  const [tiers, setTiers] = useState<TierRow[]>(createDefaultTiers);
  const [boardTitle, setBoardTitle] = useState("Mon classement animé");
  const [searchTerm, setSearchTerm] = useState("");
  const [targetTier, setTargetTier] = useState<TierKey>("S");
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const sharedTierPreview = useMemo(
    () => (sharedTierToken ? decodeTierListShare(sharedTierToken) : null),
    [sharedTierToken],
  );

  const trending = useQuery(browseQuery({ page: 1, perPage: 18, sort: "TRENDING_DESC" }));
  const searchQuery = useQuery(
    browseQuery({
      page: 1,
      perPage: 10,
      sort: "POPULARITY_DESC",
      ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
    }),
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(TIER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { title?: string; tiers?: TierRow[] };
        if (parsed.title) setBoardTitle(parsed.title);
        if (Array.isArray(parsed.tiers) && parsed.tiers.length === 5) {
          setTiers(parsed.tiers);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const persist = (nextTiers: TierRow[], nextTitle = boardTitle) => {
    setTiers(nextTiers);
    try {
      window.localStorage.setItem(
        TIER_STORAGE_KEY,
        JSON.stringify({ title: nextTitle, tiers: nextTiers }),
      );
    } catch {
      // ignore
    }
  };

  const handleAdd = (item: TierItem, key: TierKey = targetTier) => {
    persist(addTierItem(tiers, key, item));
  };

  const handleMove = (itemId: number, key: TierKey) => {
    persist(moveTierItem(tiers, itemId, key));
    setSelectedItemId(null);
  };

  const handleRemove = (itemId: number) => {
    persist(removeTierItem(tiers, itemId));
    if (selectedItemId === itemId) setSelectedItemId(null);
  };

  const handleImportFromWatchList = () => {
    if (watchList.length === 0) return;
    let next = tiers;
    for (const entry of watchList.slice(0, 20)) {
      const key: TierKey =
        entry.status === "Favoris"
          ? "S"
          : entry.status === "Terminés"
            ? "A"
            : entry.status === "En cours"
              ? "B"
              : "C";
      next = addTierItem(next, key, {
        id: entry.animeId,
        title: entry.title,
        coverImage: entry.coverImage ?? "",
      });
    }
    persist(next);
    setExportNotice(`${Math.min(20, watchList.length)} animés importés depuis Ma Liste.`);
    window.setTimeout(() => setExportNotice(null), 2600);
  };

  const handleSeedTrending = () => {
    const list = trending.data?.media ?? [];
    if (list.length === 0) return;
    let next = createDefaultTiers();
    list.slice(0, 10).forEach((m, idx) => {
      const key: TierKey = idx < 2 ? "S" : idx < 5 ? "A" : idx < 8 ? "B" : "C";
      next = addTierItem(next, key, {
        id: m.id,
        title: titleOf(m),
        coverImage: m.coverImage.large ?? m.coverImage.extraLarge ?? "",
        score: m.averageScore,
      });
    });
    persist(next);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ title: boardTitle, tiers }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nocturia-tier-list.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPng = () => {
    const width = 1200;
    const rowHeight = 128;
    const headerHeight = 96;
    const height = headerHeight + tiers.length * rowHeight + 48;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#08080b";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "600 30px Georgia, serif";
    ctx.fillText(boardTitle, 36, 56);

    ctx.fillStyle = "#a1a1aa";
    ctx.font = "500 14px monospace";
    ctx.fillText("CRÉÉ AVEC NOCTURIA STUDIO", width - 270, 54);

    tiers.forEach((row, index) => {
      const y = headerHeight + index * rowHeight;
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      ctx.fillRect(36, y, width - 72, rowHeight - 12);

      ctx.fillStyle = row.color;
      ctx.fillRect(36, y, 130, rowHeight - 12);

      ctx.fillStyle = "#09090b";
      ctx.font = "700 32px sans-serif";
      ctx.fillText(row.key, 88, y + 66);

      ctx.fillStyle = "#f4f4f5";
      ctx.font = "500 15px sans-serif";
      const titles = row.items.map((it) => it.title).slice(0, 6);
      if (titles.length === 0) {
        ctx.fillStyle = "#71717a";
        ctx.fillText("Aucun animé dans ce rang", 190, y + 62);
      } else {
        titles.forEach((t, ti) => {
          const col = ti % 3;
          const line = Math.floor(ti / 3);
          ctx.fillStyle = "rgba(255,255,255,0.08)";
          ctx.fillRect(184 + col * 320, y + 16 + line * 48, 304, 38);
          ctx.fillStyle = "#f4f4f5";
          const clipped = t.length > 28 ? `${t.slice(0, 27)}…` : t;
          ctx.fillText(clipped, 198 + col * 320, y + 40 + line * 48);
        });
      }
    });

    const link = document.createElement("a");
    link.download = "nocturia-tier-list.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    setExportNotice("Image PNG téléchargée !");
    window.setTimeout(() => setExportNotice(null), 2400);
  };

  const candidates = searchTerm.trim()
    ? (searchQuery.data?.media ?? [])
    : (trending.data?.media ?? []);

  const totalPlaced = tiers.reduce((sum, r) => sum + r.items.length, 0);

  const handleShareTierListLink = async () => {
    if (typeof window === "undefined") return;
    const token = encodeTierListShare({
      title: boardTitle,
      ...(activeProfile?.name ? { author: activeProfile.name } : {}),
      tiers,
    });
    const url = `${window.location.origin}/outils?tab=tierlist&tier=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      setExportNotice("Lien de partage copié dans le presse-papier !");
      window.setTimeout(() => {
        setCopiedShareLink(false);
        setExportNotice(null);
      }, 2400);
    } catch {
      // ignore
    }
  };

  const handleCloneSharedTierList = () => {
    if (!sharedTierPreview) return;
    const base = createDefaultTiers();
    const clonedTiers: TierRow[] = base.map((row) => {
      const incoming = sharedTierPreview.tiers.find((t) => t.key === row.key);
      return {
        ...row,
        items: (incoming?.items ?? []).map((it) => ({
          id: it.id,
          title: it.title,
          coverImage: it.coverImage,
          score: null,
        })),
      };
    });
    setBoardTitle(sharedTierPreview.title);
    persist(clonedTiers, sharedTierPreview.title);
    setExportNotice(`Tier List « ${sharedTierPreview.title} » clonée dans ton studio !`);
    window.setTimeout(() => setExportNotice(null), 3000);
    onClearSharedTier?.();
  };

  return (
    <div className="space-y-6">
      {sharedTierPreview ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/40 bg-primary/14 p-4 sm:px-5">
          <div className="min-w-0">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary">
              Tier List partagée
              {sharedTierPreview.author ? ` par ${sharedTierPreview.author}` : ""}
            </p>
            <p className="mt-0.5 truncate font-serif text-lg font-medium text-foreground">
              {sharedTierPreview.title}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {sharedTierPreview.tiers.reduce((s, r) => s + r.items.length, 0)} animés classés (S–D)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloneSharedTierList}
              className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <Layers className="h-3.5 w-3.5" />
              Cloner dans mon studio
            </button>
            <button
              type="button"
              onClick={() => onClearSharedTier?.()}
              aria-label="Ignorer la Tier List partagée"
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* En-tête & actions */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <Layers className="h-4 w-4" />
              <span>Classement personnel · S à D</span>
            </div>
            <input
              type="text"
              value={boardTitle}
              onChange={(e) => {
                setBoardTitle(e.target.value);
                persist(tiers, e.target.value);
              }}
              aria-label="Titre du classement"
              className="mt-1.5 w-full bg-transparent font-serif text-2xl font-medium text-foreground focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {watchList.length > 0 ? (
              <button
                type="button"
                onClick={handleImportFromWatchList}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/14 px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-primary/22"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Importer ma liste
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSeedTrending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.07]"
            >
              Remplir avec les tendances
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Télécharger l&apos;image
            </button>
            <button
              type="button"
              onClick={() => void handleShareTierListLink()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/14 px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-primary/22"
            >
              {copiedShareLink ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Share2 className="h-3.5 w-3.5 text-primary" />
              )}
              {copiedShareLink ? "Lien copié" : "Partager le lien"}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              Sauvegarder
            </button>
            <button
              type="button"
              onClick={() => persist(createDefaultTiers())}
              aria-label="Réinitialiser le classement"
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.03] text-muted-foreground hover:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {exportNotice ? (
          <p className="mt-3 text-xs font-medium text-primary">{exportNotice}</p>
        ) : null}
      </div>

      {/* Tier Board */}
      <div className="space-y-2.5">
        {tiers.map((row) => (
          <div
            key={row.key}
            className="grid overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.02] sm:grid-cols-[136px_1fr]"
          >
            <button
              type="button"
              onClick={() => {
                if (selectedItemId !== null) {
                  handleMove(selectedItemId, row.key);
                } else {
                  setTargetTier(row.key);
                }
              }}
              className={cn(
                "flex items-center justify-between gap-2 px-4 py-3 text-left transition-opacity sm:flex-col sm:justify-center sm:text-center",
                selectedItemId !== null && "ring-2 ring-inset ring-white/70",
              )}
              style={{ backgroundColor: `${row.color}28`, borderRight: `1px solid ${row.color}55` }}
            >
              <span className="font-serif text-2xl font-bold" style={{ color: row.color }}>
                {row.key}
              </span>
              <span className="text-[11px] font-medium text-foreground/85">
                {row.label.replace(/^[SABCD]\s*·\s*/, "")}
              </span>
            </button>

            <div className="flex min-h-[86px] flex-wrap items-center gap-2.5 p-3">
              {row.items.length === 0 ? (
                <p className="text-xs text-muted-foreground/70">
                  {selectedItemId !== null
                    ? `Cliquez sur le rang ${row.key} à gauche pour placer votre sélection ici.`
                    : "Ajoutez des animés ci-dessous pour remplir ce rang."}
                </p>
              ) : (
                row.items.map((item) => {
                  const selected = selectedItemId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "group relative flex items-center gap-2 rounded-2xl border p-1.5 pr-2.5 transition-all",
                        selected
                          ? "border-primary bg-primary/20 ring-2 ring-primary/50"
                          : "border-white/[0.1] bg-black/40 hover:border-white/[0.22]",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedItemId(selected ? null : item.id)}
                        className="flex items-center gap-2 text-left"
                      >
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            className="h-12 w-9 shrink-0 rounded-lg object-cover"
                          />
                        ) : null}
                        <span className="max-w-[130px] truncate text-xs font-medium text-foreground">
                          {item.title}
                        </span>
                      </button>

                      <div className="flex items-center gap-0.5">
                        {TIER_KEYS.filter((k) => k !== row.key).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => handleMove(item.id, k)}
                            title={`Déplacer en ${k}`}
                            className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.06] font-mono text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                          >
                            {k}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          aria-label={`Retirer ${item.title}`}
                          className="ml-0.5 grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Sélecteur d'animés */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Ajouter des animés ({totalPlaced} placés)
            </h3>
            <p className="text-xs text-muted-foreground">
              Choisissez un rang puis cliquez sur un animé pour l&apos;ajouter.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Rang :</span>
            {TIER_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTargetTier(k)}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg border font-mono text-xs font-bold transition-colors",
                  targetTier === k
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/[0.1] bg-white/[0.03] text-muted-foreground hover:text-foreground",
                )}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Rechercher un animé à classer…"
            className="h-10 w-full rounded-xl border border-white/[0.12] bg-white/[0.03] pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground/55 focus:border-primary/60 focus:outline-none"
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {candidates.slice(0, 12).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                handleAdd({
                  id: m.id,
                  title: titleOf(m),
                  coverImage: m.coverImage.large ?? m.coverImage.extraLarge ?? "",
                  score: m.averageScore,
                })
              }
              className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02] text-left transition-colors hover:border-primary/50"
            >
              <div className="aspect-[2/3] overflow-hidden">
                <img
                  src={m.coverImage.large ?? m.coverImage.extraLarge ?? ""}
                  alt={titleOf(m)}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-2">
                <p className="truncate text-[11px] font-medium text-foreground">{titleOf(m)}</p>
              </div>
              <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/80 text-white transition-colors group-hover:bg-primary">
                <Plus className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
