"use client";

import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, ChevronLeft, ChevronRight, Download, Pin, Plus, Sparkles, X } from "lucide-react";
import { mediaByIdsQuery, genreLabel, type Media } from "@/lib/anilist";
import { useProfile, type WatchListEntry } from "@/lib/profiles";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { computeProfileAnalytics } from "@/lib/nocturia-pro";
import { cn } from "@/lib/utils";

interface ProfileShowcaseProps {
  profileId: string;
  profileName: string;
  rankLabel: string;
  rankLevel: number;
  streakDays: number;
  onOpenWrapped: () => void;
}

const CHART_COLORS = ["#a855f7", "#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];

export function downloadMemberCardPng(params: {
  profileName: string;
  rankLabel: string;
  rankLevel: number;
  streakDays: number;
  totalAnime: number;
  totalEpisodes: number;
  estimatedHours: number;
  personaTitle: string;
  topGenres: string[];
  pinnedTitles: string[];
  filename?: string;
}) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Obsidian cinematic gradient background
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, "#09090d");
  bg.addColorStop(0.55, "#12101d");
  bg.addColorStop(1, "#09090d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle violet ambient glow
  const glow = ctx.createRadialGradient(960, 120, 20, 960, 120, 420);
  glow.addColorStop(0, "rgba(168, 85, 247, 0.32)");
  glow.addColorStop(1, "rgba(168, 85, 247, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 630);

  // Border frame
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 1144, 574);

  // Header brand
  ctx.fillStyle = "#c084fc";
  ctx.font = "600 18px monospace";
  ctx.fillText("NOCTURIA · PASSEPORT MEMBRE", 72, 92);

  // Profile name
  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 56px Georgia, serif";
  ctx.fillText(params.profileName.slice(0, 26), 72, 168);

  // Persona & rank
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillText(
    `${params.personaTitle}  ·  Rang ${params.rankLevel} (${params.rankLabel})  ·  Série ${params.streakDays}j`,
    72,
    214,
  );

  // Stats row
  const stats = [
    { label: "ANIMÉS SUIVIS", value: String(params.totalAnime) },
    { label: "ÉPISODES VUS", value: String(params.totalEpisodes) },
    { label: "TEMPS ESTIMÉ", value: `~${params.estimatedHours} h` },
  ];
  stats.forEach((s, idx) => {
    const x = 72 + idx * 345;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(x, 260, 315, 116);
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.strokeRect(x, 260, 315, 116);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 14px monospace";
    ctx.fillText(s.label, x + 24, 298);

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 40px monospace";
    ctx.fillText(s.value, x + 24, 352);
  });

  // Top genres
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 15px monospace";
  ctx.fillText("GENRES FAVORIS", 72, 434);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 22px system-ui, sans-serif";
  ctx.fillText(
    params.topGenres.length > 0
      ? params.topGenres.slice(0, 4).join("  ·  ")
      : "Exploration en cours",
    72,
    470,
  );

  // Pinned Top 4
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 15px monospace";
  ctx.fillText("TOP ÉPINGLÉS", 72, 524);
  ctx.fillStyle = "#c084fc";
  ctx.font = "500 20px Georgia, serif";
  ctx.fillText(
    params.pinnedTitles.length > 0
      ? params.pinnedTitles.slice(0, 4).join("  ·  ").slice(0, 88)
      : "Sélectionne tes 4 animés cultes sur Nocturia",
    72,
    558,
  );

  const link = document.createElement("a");
  link.download = params.filename ?? "nocturia-carte-membre.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function ProfileShowcaseAndAnalytics({
  profileId,
  profileName,
  rankLabel,
  rankLevel,
  streakDays,
  onOpenWrapped,
}: ProfileShowcaseProps) {
  const { watchList } = useProfile();
  const allNotes = useAllAnimeNotes();
  const [pinnedIds, setPinnedIds] = useState<number[]>([]);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);

  useEffect(() => {
    const storageKey = `nocturia:pinned-top4:${profileId}`;
    try {
      const local = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(local)) {
        setPinnedIds(local.filter((n): n is number => typeof n === "number").slice(0, 4));
      }
    } catch {
      // ignore
    }
    void fetch(`/api/profile/pinned?profileId=${encodeURIComponent(profileId)}`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { ok?: boolean; pinnedAnimeIds?: number[] } | null) => {
        if (json?.ok && Array.isArray(json.pinnedAnimeIds) && json.pinnedAnimeIds.length > 0) {
          setPinnedIds(json.pinnedAnimeIds.slice(0, 4));
        }
      })
      .catch(() => {});
  }, [profileId]);

  const persistPinned = async (next: number[]) => {
    const unique = Array.from(new Set(next)).slice(0, 4);
    setPinnedIds(unique);
    try {
      window.localStorage.setItem(`nocturia:pinned-top4:${profileId}`, JSON.stringify(unique));
    } catch {
      // ignore
    }
    try {
      await fetch("/api/profile/pinned", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ profileId, pinnedAnimeIds: unique }),
      });
    } catch {
      // ignore offline
    }
  };

  const watchIds = useMemo(() => watchList.slice(0, 40).map((w) => w.animeId), [watchList]);
  const metaQuery = useQuery(mediaByIdsQuery(watchIds, "profile-analytics-meta"));

  const analytics = useMemo(() => {
    const metaById = new Map<number, Pick<Media, "genres" | "studios">>();
    for (const m of metaQuery.data ?? []) {
      metaById.set(m.id, { genres: m.genres, studios: m.studios });
    }
    return computeProfileAnalytics(watchList, allNotes, metaById);
  }, [watchList, allNotes, metaQuery.data]);

  const estimatedDays = Math.round((analytics.totalHours / 24) * 10) / 10;

  const pinnedEntries: Array<WatchListEntry | null> = [0, 1, 2, 3].map((slot) => {
    const id = pinnedIds[slot];
    if (!id) return null;
    return watchList.find((w) => w.animeId === id) ?? null;
  });

  const handleAssignSlot = (animeId: number) => {
    if (pickerSlot === null) return;
    const next = [...pinnedIds];
    const existingIdx = next.indexOf(animeId);
    if (existingIdx >= 0) next.splice(existingIdx, 1);
    next.splice(pickerSlot, 0, animeId);
    void persistPinned(next);
    setPickerSlot(null);
  };

  const handleClearSlot = (slot: number) => {
    const next = pinnedIds.filter((_, idx) => idx !== slot);
    void persistPinned(next);
  };

  const handleExportCard = () => {
    downloadMemberCardPng({
      profileName,
      rankLabel,
      rankLevel,
      streakDays,
      totalAnime: analytics.totalAnime,
      totalEpisodes: analytics.totalEpisodes,
      estimatedHours: analytics.totalHours,
      personaTitle: analytics.persona.title,
      topGenres: analytics.topGenres.map((g) => genreLabel(g.name)),
      pinnedTitles: pinnedEntries
        .filter((e): e is WatchListEntry => Boolean(e))
        .map((e) => e.title),
    });
  };

  return (
    <div className="space-y-6">
      {/* Top 4 Animés Épinglés (façon Letterboxd) */}
      <section className="rounded-2xl border border-white/[0.09] bg-surface/85 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
              Vitrine personnelle
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-medium text-foreground">
              Mes 4 animés favoris épinglés
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCard}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground hover:border-primary/45"
            >
              <Download className="h-3.5 w-3.5 text-primary" />
              Carte Membre PNG
            </button>
            <button
              type="button"
              onClick={onOpenWrapped}
              data-testid="open-wrapped-btn"
              className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Nocturia Wrapped
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {pinnedEntries.map((entry, slot) => (
            <div
              key={slot}
              className="group relative overflow-hidden rounded-xl border border-white/[0.09] bg-background/50"
            >
              {entry ? (
                <>
                  <Link
                    to="/anime/$id"
                    params={{ id: String(entry.animeId) }}
                    search={{ season: undefined, episode: undefined }}
                    className="block"
                  >
                    {entry.coverImage ? (
                      <img
                        src={entry.coverImage}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="aspect-[2/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="grid aspect-[2/3] w-full place-items-center bg-surface text-xs text-muted-foreground">
                        {entry.title}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2.5 pt-8">
                      <p className="line-clamp-2 font-serif text-xs font-medium text-white">
                        {entry.title}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleClearSlot(slot)}
                    aria-label={`Retirer ${entry.title} des épinglés`}
                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white/80 opacity-0 transition-opacity hover:text-white group-hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setPickerSlot(slot)}
                  disabled={watchList.length === 0}
                  className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-foreground disabled:opacity-45"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04]">
                    {watchList.length > 0 ? (
                      <Plus className="h-4 w-4 text-primary" />
                    ) : (
                      <Pin className="h-4 w-4" />
                    )}
                  </span>
                  <span>Épingler #{slot + 1}</span>
                </button>
              )}
            </div>
          ))}
        </div>

        {pickerSlot !== null ? (
          <div className="mt-4 rounded-xl border border-primary/35 bg-background/85 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground">
                Choisir un animé de Ma Liste pour l'emplacement #{pickerSlot + 1}
              </p>
              <button
                type="button"
                onClick={() => setPickerSlot(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Annuler
              </button>
            </div>
            <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {watchList.map((item) => (
                <button
                  key={item.animeId}
                  type="button"
                  onClick={() => handleAssignSlot(item.animeId)}
                  className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-surface p-2 text-left text-xs hover:border-primary/45"
                >
                  {item.coverImage ? (
                    <img
                      src={item.coverImage}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-10 w-7 shrink-0 rounded object-cover"
                    />
                  ) : null}
                  <span className="line-clamp-2 font-medium text-foreground">{item.title}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Visual Analytics Recharts : Genres favoris, Répartition statuts, Courbe des notes */}
      {watchList.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-white/[0.09] bg-surface/85 p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-medium text-foreground">
                  Top Genres regardés
                </h3>
                <p className="text-xs text-muted-foreground">
                  {analytics.topStudio
                    ? `Studio favori : ${analytics.topStudio}`
                    : analytics.persona.title}
                </p>
              </div>
              <span className="font-mono text-xs text-primary">{analytics.persona.title}</span>
            </div>
            <div className="mt-4 h-56 w-full">
              {analytics.topGenres.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topGenres.map((g) => ({
                      name: genreLabel(g.name),
                      count: g.value,
                    }))}
                    layout="vertical"
                    margin={{ left: 8, right: 16, top: 4, bottom: 4 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={96}
                      tick={{ fill: "#a1a1aa", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111116",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                      {analytics.topGenres.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-xs text-muted-foreground">
                  Analyse des genres en cours…
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.09] bg-surface/85 p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-medium text-foreground">
                  Statuts &amp; Notes personnelles
                </h3>
                <p className="text-xs text-muted-foreground">
                  {analytics.averageRating
                    ? `Moyenne personnelle : ${analytics.averageRating} / 10`
                    : `${analytics.totalAnime} animés suivis · ${estimatedDays} jours estimés`}
                </p>
              </div>
              <Award className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-4 grid h-56 grid-cols-2 items-center gap-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.statusData.filter((s) => s.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={70}
                    paddingAngle={3}
                  >
                    {analytics.statusData
                      .filter((s) => s.value > 0)
                      .map((entry, idx) => (
                        <Cell key={entry.name} fill={entry.color || CHART_COLORS[idx % 4]} />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111116",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 text-xs">
                {analytics.statusData.map((seg) => (
                  <div key={seg.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.name}
                    </span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {seg.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

interface WrappedModalProps {
  open: boolean;
  onClose: () => void;
  profileName: string;
  rankLabel: string;
  rankLevel: number;
  streakDays: number;
}

export function NocturiaWrappedModal({
  open,
  onClose,
  profileName,
  rankLabel,
  rankLevel,
  streakDays,
}: WrappedModalProps) {
  const { watchList } = useProfile();
  const allNotes = useAllAnimeNotes();
  const [slide, setSlide] = useState(0);

  const watchIds = useMemo(() => watchList.slice(0, 40).map((w) => w.animeId), [watchList]);
  const metaQuery = useQuery({
    ...mediaByIdsQuery(watchIds, "wrapped-meta"),
    enabled: open && watchIds.length > 0,
  });

  const analytics = useMemo(() => {
    const metaById = new Map<number, Pick<Media, "genres" | "studios">>();
    for (const m of metaQuery.data ?? []) {
      metaById.set(m.id, { genres: m.genres, studios: m.studios });
    }
    return computeProfileAnalytics(watchList, allNotes, metaById);
  }, [watchList, allNotes, metaQuery.data]);

  const estimatedDays = Math.round((analytics.totalHours / 24) * 10) / 10;

  useEffect(() => {
    if (!open) return;
    setSlide(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setSlide((s) => Math.min(3, s + 1));
      else if (e.key === "ArrowLeft") setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const year = new Date().getFullYear();
  const topTitles = [...watchList]
    .sort((a, b) => b.episode - a.episode)
    .slice(0, 4)
    .map((e) => e.title);

  const slides = [
    {
      eyebrow: `NOCTURIA WRAPPED ${year}`,
      title: `${analytics.totalHours} heures d'animation`,
      metric: `${analytics.totalEpisodes} épisodes`,
      sub: `Répartis sur ${analytics.totalAnime} animés (${estimatedDays} jours cumulés).`,
    },
    {
      eyebrow: "TES UNIVERS FAVORIS",
      title: analytics.topGenres[0] ? genreLabel(analytics.topGenres[0].name) : "Découverte libre",
      metric: analytics.topStudio
        ? `Studio · ${analytics.topStudio}`
        : `${analytics.completionRate}% terminés`,
      sub:
        analytics.topGenres.length > 0
          ? `Top genres : ${analytics.topGenres
              .slice(0, 4)
              .map((g) => genreLabel(g.name))
              .join(" · ")}`
          : "Ajoute quelques animés pour révéler tes genres dominants.",
    },
    {
      eyebrow: "TON ARCHÉTYPE NOCTURIA",
      title: analytics.persona.title,
      metric: analytics.averageRating
        ? `Note moyenne ${analytics.averageRating}/10`
        : `Rang ${rankLevel} · ${rankLabel}`,
      sub: analytics.persona.subtitle,
    },
    {
      eyebrow: "TON BILAN PARTAGEABLE",
      title: profileName,
      metric: `${analytics.totalEpisodes} ép. · ~${analytics.totalHours}h`,
      sub:
        topTitles.length > 0
          ? `Titres marquants : ${topTitles.join(" · ")}`
          : "Prêt pour ta prochaine saison sur Nocturia.",
    },
  ];

  const current = slides[slide]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nocturia Wrapped"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-primary/35 bg-gradient-to-br from-[#0e0c18] via-[#141024] to-[#0a0a10] p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex flex-1 gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Diapositive ${idx + 1}`}
                onClick={() => setSlide(idx)}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-all",
                  idx <= slide ? "bg-primary" : "bg-white/15",
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer Nocturia Wrapped"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.12] text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-[260px] py-4 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            {current.eyebrow}
          </p>
          <h2 className="mt-4 font-serif text-4xl font-medium tracking-tight text-balance text-foreground sm:text-5xl">
            {current.title}
          </h2>
          <p className="mt-4 font-mono text-lg font-semibold text-primary tabular-nums">
            {current.metric}
          </p>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            {current.sub}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex h-10 items-center gap-1 rounded-full border border-white/[0.12] px-4 text-xs font-semibold text-foreground disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" /> Précédent
          </button>

          {slide === slides.length - 1 ? (
            <button
              type="button"
              onClick={() =>
                downloadMemberCardPng({
                  profileName,
                  rankLabel,
                  rankLevel,
                  streakDays,
                  totalAnime: analytics.totalAnime,
                  totalEpisodes: analytics.totalEpisodes,
                  estimatedHours: analytics.totalHours,
                  personaTitle: analytics.persona.title,
                  topGenres: analytics.topGenres.map((g) => genreLabel(g.name)),
                  pinnedTitles: topTitles,
                  filename: `nocturia-wrapped-${year}.png`,
                })
              }
              className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
            >
              <Download className="h-4 w-4" />
              Télécharger ma carte PNG
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
              className="nx-gradient-btn inline-flex h-10 items-center gap-1 rounded-full px-5 text-xs font-semibold"
            >
              Suivant <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
