import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { CalendarPlus, Clock, Download, FileUp, Play, Sparkles, Upload } from "lucide-react";
import { browseQuery, currentSeason, titleOf } from "@/lib/anilist";
import { useProfile } from "@/lib/profiles";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import {
  computeWatchPlan,
  computeWrappedStats,
  generateAiringIcs,
  parseAniListJson,
  parseMalXml,
  type ImportedAnimeEntry,
} from "@/lib/nocturia-tools";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

const WHEEL_COLORS = [
  "#8b5cf6",
  "#6366f1",
  "#ec4899",
  "#14b8a6",
  "#f59e0b",
  "#3b82f6",
  "#a855f7",
  "#10b981",
];

export function RouletteAndPlannerTool() {
  const { watchList, activeProfile, addToWatchList } = useProfile();
  const notesMap = useAllAnimeNotes();
  const { preferences } = useThemePreferences();
  const now = currentSeason();

  const trending = useQuery(browseQuery({ page: 1, perPage: 12, sort: "TRENDING_DESC" }));
  const seasonData = useQuery(
    browseQuery({ season: now.season, year: now.year, page: 1, perPage: 24 }),
  );

  // ── 1. Canvas Wheel of Fortune ─────────────────────────────────────────────
  const [wheelSource, setWheelSource] = useState<"trending" | "watchlist">("trending");
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<{ id: number; title: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const wheelItems = useMemo(() => {
    if (wheelSource === "watchlist" && watchList.length >= 2) {
      return watchList.slice(0, 8).map((e) => ({ id: e.animeId, title: e.title }));
    }
    return (trending.data?.media ?? []).slice(0, 8).map((m) => ({
      id: m.id,
      title: titleOf(m),
    }));
  }, [trending.data?.media, watchList, wheelSource]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || wheelItems.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = 320;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 10;
    const arc = (Math.PI * 2) / wheelItems.length;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);

    wheelItems.forEach((item, i) => {
      const start = i * arc;
      const end = start + arc;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length]!;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#09090f";
      ctx.stroke();

      ctx.save();
      ctx.rotate(start + arc / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 11.5px sans-serif";
      const label = item.title.length > 16 ? `${item.title.slice(0, 15)}…` : item.title;
      ctx.fillText(label, radius - 14, 4);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = "#0e0e16";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.restore();
  }, [rotation, wheelItems]);

  const spinWheel = () => {
    if (spinning || wheelItems.length === 0) return;
    setSpinning(true);
    setWinner(null);

    const startRot = rotation;
    const extraTurns = 5 * Math.PI * 2 + Math.random() * Math.PI * 2;
    const duration = 3200;
    const startTime = performance.now();

    const step = (nowTs: number) => {
      const t = Math.min(1, (nowTs - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startRot + extraTurns * eased;
      setRotation(current);

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        setSpinning(false);
        const arc = (Math.PI * 2) / wheelItems.length;
        // Pointer sits at top (-PI/2)
        const normalized =
          (((Math.PI * 1.5 - current) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(normalized / arc) % wheelItems.length;
        const picked = wheelItems[idx] ?? wheelItems[0]!;
        setWinner(picked);
        if (preferences.confettiEnabled) {
          try {
            void confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
          } catch {
            // ignore
          }
        }
      }
    };
    requestAnimationFrame(step);
  };

  // ── 2. Marathon Watch Planner ──────────────────────────────────────────────
  const [totalEp, setTotalEp] = useState(24);
  const [currentEp, setCurrentEp] = useState(0);
  const [perDay, setPerDay] = useState(3);
  const [epMin, setEpMin] = useState(24);
  const [skipOpEd, setSkipOpEd] = useState(true);

  const plan = useMemo(
    () =>
      computeWatchPlan({
        totalEpisodes: totalEp,
        currentEpisode: currentEp,
        episodesPerDay: perDay,
        minutesPerEpisode: epMin,
        skipIntroOutro: skipOpEd,
      }),
    [currentEp, epMin, perDay, skipOpEd, totalEp],
  );

  // ── 3. Nocturia Wrapped PNG Card ───────────────────────────────────────────
  const wrapped = useMemo(() => {
    const ratings = Object.values(notesMap)
      .map((n) => n.rating)
      .filter((r): r is number => typeof r === "number" && r > 0);
    return computeWrappedStats(watchList, ratings);
  }, [notesMap, watchList]);

  const downloadWrappedPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, "#0b0915");
    grad.addColorStop(0.55, "#150f2b");
    grad.addColorStop(1, "#08080b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle radial violet glow
    const glow = ctx.createRadialGradient(960, 120, 10, 960, 120, 420);
    glow.addColorStop(0, "rgba(139,92,246,0.38)");
    glow.addColorStop(1, "rgba(139,92,246,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = "#c4b5fd";
    ctx.font = "600 18px monospace";
    ctx.fillText("NOCTURIA WRAPPED · CARTE CINÉPHILE", 64, 78);

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 48px Georgia, serif";
    ctx.fillText(activeProfile?.name ?? "Spectateur Nocturia", 64, 148);

    ctx.fillStyle = "#a78bfa";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(wrapped.personalityTitle, 64, 196);

    ctx.fillStyle = "#d4d4d8";
    ctx.font = "400 18px sans-serif";
    ctx.fillText(wrapped.personalitySubtitle, 64, 232);

    const kpis = [
      { label: "ANIMÉS SUIVIS", value: String(wrapped.totalAnime) },
      { label: "ÉPISODES VUS", value: String(wrapped.totalEpisodes) },
      { label: "HEURES DE VISIONNAGE", value: `${wrapped.totalHours} h` },
      { label: "TAUX DE COMPLÉTION", value: `${wrapped.completionRate}%` },
    ];

    kpis.forEach((kpi, idx) => {
      const x = 64 + idx * 274;
      const y = 290;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x, y, 250, 134);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.strokeRect(x, y, 250, 134);

      ctx.fillStyle = "#a1a1aa";
      ctx.font = "600 13px monospace";
      ctx.fillText(kpi.label, x + 22, y + 40);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 40px sans-serif";
      ctx.fillText(kpi.value, x + 22, y + 98);
    });

    ctx.fillStyle = "#a1a1aa";
    ctx.font = "600 14px monospace";
    ctx.fillText("TOP TITRES SUIVIS", 64, 486);

    ctx.fillStyle = "#f4f4f5";
    ctx.font = "500 20px sans-serif";
    const tops =
      wrapped.topTitles.length > 0
        ? wrapped.topTitles.join("  ·  ")
        : "En cours de découverte sur Nocturia";
    ctx.fillText(tops.slice(0, 76), 64, 526);

    ctx.fillStyle = "#71717a";
    ctx.font = "500 15px monospace";
    ctx.fillText("nocturia.app", 64, 586);

    const a = document.createElement("a");
    a.download = "nocturia-wrapped.png";
    a.href = canvas.toDataURL("image/png");
    a.click();
  };

  // ── 4. MAL XML / AniList JSON Importer & .ics Calendar Export ──────────────
  const [importedEntries, setImportedEntries] = useState<ImportedAnimeEntry[]>([]);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const handleFileImport = async (file: File) => {
    if (file.size > 2_500_000) {
      setImportMsg("Fichier trop volumineux (max 2,5 Mo).");
      return;
    }
    const text = await file.text();
    const entries = file.name.toLowerCase().endsWith(".xml")
      ? parseMalXml(text)
      : parseAniListJson(text);
    setImportedEntries(entries);
    setImportMsg(
      entries.length > 0
        ? `${entries.length} animés détectés prêts à être ajoutés à Ma Liste.`
        : "Aucun animé reconnu dans ce fichier (format MAL XML ou AniList/Nocturia JSON attendu).",
    );
  };

  const applyImportedToWatchList = () => {
    let added = 0;
    for (const entry of importedEntries.slice(0, 100)) {
      const id = entry.anilistId ?? entry.malId;
      if (!id) continue;
      addToWatchList({
        animeId: id,
        title: entry.title,
        coverImage: "",
        status: entry.status,
        episode: entry.episode,
        totalEpisodes: entry.totalEpisodes,
        language: preferences.defaultLanguage,
      });
      added += 1;
    }
    setImportMsg(
      added > 0
        ? `${added} animés importés dans Ma Liste !`
        : "Impossible d'importer : aucun identifiant AniList/MAL trouvé.",
    );
  };

  const handleExportSeasonIcs = () => {
    const nowMs = Date.now();
    const airing = (seasonData.data?.media ?? []).flatMap((m) => {
      const next = m.nextAiringEpisode;
      if (!next || typeof next.timeUntilAiring !== "number" || next.timeUntilAiring <= 0) return [];
      return [
        {
          id: m.id,
          title: titleOf(m),
          episode: next.episode,
          airingAtMs: nowMs + next.timeUntilAiring * 1000,
          durationMinutes: 24,
          url:
            typeof window !== "undefined" ? `${window.location.origin}/anime/${m.id}` : undefined,
        },
      ];
    });
    if (airing.length === 0) return;
    const ics = generateAiringIcs(airing, `Nocturia — Saison ${now.year}`, nowMs);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nocturia-saison-${now.year}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Tirage au sort */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-primary">Tirage au sort</p>
            <h3 className="mt-1 font-serif text-xl font-medium text-foreground">
              Laissez le hasard choisir ce soir
            </h3>
          </div>
          <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.02] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setWheelSource("trending")}
              className={cn(
                "rounded-lg px-3 py-1 transition-colors",
                wheelSource === "trending"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground",
              )}
            >
              Tendances
            </button>
            <button
              type="button"
              disabled={watchList.length < 2}
              onClick={() => setWheelSource("watchlist")}
              className={cn(
                "rounded-lg px-3 py-1 transition-colors disabled:opacity-40",
                wheelSource === "watchlist"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground",
              )}
            >
              Ma Liste
            </button>
          </div>
        </div>

        <div className="relative mt-5 flex flex-col items-center">
          <div
            aria-hidden="true"
            className="z-10 mb-[-10px] h-0 w-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-white drop-shadow"
          />
          <canvas ref={canvasRef} className="h-[280px] w-[280px] sm:h-[320px] sm:w-[320px]" />

          <button
            type="button"
            disabled={spinning || wheelItems.length === 0}
            onClick={spinWheel}
            className="nx-gradient-btn mt-4 inline-flex h-11 items-center gap-2 rounded-xl px-7 text-sm font-semibold disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {spinning ? "La roue tourne…" : "Lancer la roue"}
          </button>

          {winner ? (
            <div className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/12 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-primary">Choisi pour ce soir</p>
                <p className="truncate font-serif text-base font-medium text-foreground">
                  {winner.title}
                </p>
              </div>
              <Link
                to="/anime/$id"
                params={{ id: String(winner.id) }}
                search={{ season: undefined, episode: undefined }}
                className="nx-gradient-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5" />
                Regarder
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {/* 2. Calculateur de marathon */}
      <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <div>
          <p className="text-xs font-medium text-primary">Calculateur de marathon</p>
          <h3 className="mt-1 font-serif text-xl font-medium text-foreground">
            Quand aurez-vous fini votre série&nbsp;?
          </h3>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <label className="block rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
              <span className="text-xs text-muted-foreground">Nombre d&apos;épisodes</span>
              <input
                type="number"
                min={1}
                max={2000}
                value={totalEp}
                onChange={(e) => setTotalEp(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full bg-transparent font-mono text-lg font-semibold text-foreground focus:outline-none"
              />
            </label>
            <label className="block rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
              <span className="text-xs text-muted-foreground">Déjà vus</span>
              <input
                type="number"
                min={0}
                max={totalEp}
                value={currentEp}
                onChange={(e) => setCurrentEp(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent font-mono text-lg font-semibold text-foreground focus:outline-none"
              />
            </label>
            <label className="block rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
              <span className="text-xs text-muted-foreground">Épisodes par jour</span>
              <input
                type="number"
                min={1}
                max={30}
                value={perDay}
                onChange={(e) => setPerDay(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full bg-transparent font-mono text-lg font-semibold text-foreground focus:outline-none"
              />
            </label>
            <label className="block rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
              <span className="text-xs text-muted-foreground">Durée d&apos;un épisode (min)</span>
              <input
                type="number"
                min={3}
                max={120}
                value={epMin}
                onChange={(e) => setEpMin(Math.max(3, Number(e.target.value) || 24))}
                className="mt-1 w-full bg-transparent font-mono text-lg font-semibold text-foreground focus:outline-none"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setSkipOpEd((v) => !v)}
            className={cn(
              "mt-3.5 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors",
              skipOpEd
                ? "border-primary/40 bg-primary/14 text-foreground"
                : "border-white/[0.1] bg-white/[0.02] text-muted-foreground",
            )}
          >
            <Clock className="h-3.5 w-3.5 text-primary" />
            Passer les génériques (−3 min / ép.) : {skipOpEd ? "Oui" : "Non"}
          </button>
        </div>

        <div className="mt-6 border-t border-white/[0.08] pt-5">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Temps total</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-foreground tabular-nums">
                {plan.totalHours} h
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Jours</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-foreground tabular-nums">
                {plan.daysNeeded} j
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Fin estimée</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-primary tabular-nums">
                {plan.finishDateIso}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {plan.paceLabel} · environ {plan.dailyMinutes} min par jour · {plan.remainingEpisodes}{" "}
            épisodes restants
          </p>
        </div>
      </div>

      {/* 3. Bilan animé à partager */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <p className="text-xs font-medium text-primary">Votre bilan animé</p>
        <h3 className="mt-1 font-serif text-xl font-medium text-foreground">
          Une carte récapitulative à télécharger
        </h3>

        <div className="mt-4 rounded-xl border border-primary/25 bg-gradient-to-br from-[#140e27] via-[#0d0c16] to-[#08080b] p-5">
          <p className="text-xs font-medium text-primary">
            {activeProfile?.name ?? "Votre profil"}
          </p>
          <p className="mt-1 font-serif text-2xl font-medium text-foreground">
            {wrapped.personalityTitle}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{wrapped.personalitySubtitle}</p>

          <div className="mt-5 grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] pt-4">
            <div className="pr-3">
              <p className="text-[11px] text-muted-foreground">Épisodes</p>
              <p className="font-mono text-lg font-semibold text-foreground tabular-nums">
                {wrapped.totalEpisodes}
              </p>
            </div>
            <div className="px-3">
              <p className="text-[11px] text-muted-foreground">Heures</p>
              <p className="font-mono text-lg font-semibold text-foreground tabular-nums">
                {wrapped.totalHours} h
              </p>
            </div>
            <div className="pl-3">
              <p className="text-[11px] text-muted-foreground">Terminés</p>
              <p className="font-mono text-lg font-semibold text-foreground tabular-nums">
                {wrapped.completionRate}%
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={downloadWrappedPng}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-semibold"
        >
          <Download className="h-4 w-4" />
          Télécharger ma carte en image
        </button>
      </div>

      {/* 4. Agenda & import de liste */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <p className="text-xs font-medium text-primary">Agenda &amp; import</p>
        <h3 className="mt-1 font-serif text-xl font-medium text-foreground">
          Gardez vos sorties et votre liste à jour
        </h3>

        <div className="mt-5 divide-y divide-white/[0.08]">
          <div className="pb-5">
            <p className="text-sm font-medium text-foreground">
              Ajouter les sorties de la saison à votre calendrier
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Téléchargez un fichier agenda compatible avec Google Agenda, Apple Calendrier et
              Outlook.
            </p>
            <button
              type="button"
              onClick={handleExportSeasonIcs}
              className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl border border-primary/40 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/22"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-primary" />
              Télécharger le calendrier de la saison
            </button>
          </div>

          <div className="pt-5">
            <p className="text-sm font-medium text-foreground">
              Importer votre liste MyAnimeList ou AniList
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Sélectionnez votre export (.xml ou .json) pour retrouver tous vos animés ici.
            </p>
            <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.16] bg-white/[0.02] px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-white/[0.04]">
              <FileUp className="h-4 w-4 text-primary" />
              Choisir un fichier (.xml ou .json)
              <input
                type="file"
                accept=".xml,.json,application/xml,text/xml,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileImport(file);
                }}
              />
            </label>
            {importMsg ? <p className="mt-2 text-xs text-primary">{importMsg}</p> : null}
            {importedEntries.length > 0 ? (
              <button
                type="button"
                onClick={applyImportedToWatchList}
                className="nx-gradient-btn mt-3 inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5" />
                Ajouter {Math.min(100, importedEntries.length)} animés à Ma Liste
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
