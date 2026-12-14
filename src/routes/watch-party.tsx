import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  ShieldCheck,
  ShieldOff,
  SkipBack,
  SkipForward,
  Sparkles,
  Tv,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import { animeQuery, browseQuery, titleOf } from "@/lib/anilist";
import { useProfile } from "@/lib/profiles";
import {
  buildHeiwaIframeSandbox,
  computeSyncedPlaybackTime,
  formatPlaybackClock,
  normalizeRoomCode,
  type AdShieldLevel,
} from "@/lib/nocturia-pro";
import type { WatchPartyMessage, WatchPartyRoom } from "@/lib/pro-features.routes";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface WatchPartySearch {
  room?: string | undefined;
  animeId?: number | undefined;
  title?: string | undefined;
  cover?: string | undefined;
  season?: number | undefined;
  episode?: number | undefined;
  total?: number | undefined;
}

export const Route = createFileRoute("/watch-party")({
  validateSearch: (s: Record<string, unknown>): WatchPartySearch => {
    const out: WatchPartySearch = {};
    if (typeof s["room"] === "string" && s["room"].trim()) {
      const code = normalizeRoomCode(s["room"]);
      if (code) out.room = code;
    }
    const animeId = Number(s["animeId"]);
    if (Number.isInteger(animeId) && animeId > 0) out.animeId = animeId;
    if (typeof s["title"] === "string" && s["title"].trim()) out.title = s["title"].slice(0, 140);
    if (typeof s["cover"] === "string" && s["cover"].startsWith("http")) out.cover = s["cover"];
    const season = Number(s["season"]);
    if (Number.isInteger(season) && season > 0) out.season = season;
    const episode = Number(s["episode"]);
    if (Number.isInteger(episode) && episode > 0) out.episode = episode;
    const total = Number(s["total"]);
    if (Number.isInteger(total) && total > 0) out.total = total;
    return out;
  },
  head: () =>
    buildPublicPageHead({
      title: "Watch Party — Regarder entre amis en direct — Nocturia",
      description:
        "Crée un salon Watch Party synchronisé avec lecteur protégé anti-pub, horloge partagée et chat en direct.",
      path: "/watch-party",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Watch Party", path: "/watch-party" },
      ],
    }),
  component: WatchPartyPage,
});

const HEIWA_ORIGIN = "https://heiwastream.fr";
const EMBED_SITE = "pk_ugCpAa3QbiMFjy7x";

function WatchPartyPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { activeProfile, watchList } = useProfile();

  const [joinInput, setJoinInput] = useState(search.room ?? "");
  const [animeSearch, setAnimeSearch] = useState(search.title ?? "");
  const [selectedAnime, setSelectedAnime] = useState<{
    animeId: number;
    title: string;
    coverImage: string | null;
    season: number;
    episode: number;
    totalEpisodes: number;
  } | null>(() =>
    search.animeId && search.title
      ? {
          animeId: search.animeId,
          title: search.title,
          coverImage: search.cover ?? null,
          season: search.season ?? 1,
          episode: search.episode ?? 1,
          totalEpisodes: search.total ?? 12,
        }
      : null,
  );
  const [room, setRoom] = useState<WatchPartyRoom | null>(null);
  const [messages, setMessages] = useState<WatchPartyMessage[]>([]);
  const [viewerCount, setViewerCount] = useState(1);
  const [streamConnected, setStreamConnected] = useState(false);
  const [creating, setCreating] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [adShieldLevel, setAdShieldLevel] = useState<AdShieldLevel>("strict");
  const [clockTick, setClockTick] = useState(Date.now());
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const searchAnimeQuery = useQuery({
    ...browseQuery({
      page: 1,
      perPage: 6,
      ...(animeSearch.trim() ? { search: animeSearch.trim() } : { sort: "TRENDING_DESC" }),
    }),
    enabled: !search.room && !room,
  });

  const activeAnimeDetail = useQuery({
    ...animeQuery(room?.animeId ?? 0),
    enabled: Boolean(room?.animeId),
  });

  const heiwaResolution = useQuery({
    queryKey: ["watch-party-heiwa", room?.animeId, room?.season],
    queryFn: () => {
      const m = activeAnimeDetail.data!;
      return findHeiwaAnimeFromAniList({
        data: {
          anilistId: m.id,
          title: m.title,
          format: m.format,
          seasonYear: m.seasonYear,
          startYear: m.startDate?.year ?? null,
          rootYear: m.seriesRoot.year,
          rootAniListId: m.seriesRoot.id,
          aniListSeasons: m.seriesRoot.seasons,
          targetSeason: room?.season ?? m.seriesRoot.targetSeason,
          synonyms: m.synonyms,
          rootTitle: m.seriesRoot.title,
          rootSynonyms: m.seriesRoot.synonyms,
        },
      });
    },
    enabled: Boolean(room && activeAnimeDetail.data),
    staleTime: 1000 * 60 * 60,
  });

  // Live synced clock ticker
  useEffect(() => {
    if (!room) return;
    const id = window.setInterval(() => setClockTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [room]);

  // Connect to SSE stream when ?room=CODE is present
  useEffect(() => {
    const code = search.room ? normalizeRoomCode(search.room) : null;
    if (!code) {
      setRoom(null);
      setMessages([]);
      setStreamConnected(false);
      return;
    }

    let cancelled = false;
    setRoomError(null);

    void fetch(`/api/watch-party/${code}`, { credentials: "include" })
      .then((r) => r.json())
      .then((json: { ok?: boolean; room?: WatchPartyRoom; error?: string }) => {
        if (cancelled) return;
        if (!json.ok || !json.room) {
          setRoomError(json.error ?? "Salon introuvable ou expiré.");
          return;
        }
        setRoom(json.room);
        setMessages(json.room.messages ?? []);
        setViewerCount(json.room.viewerCount ?? 1);
      })
      .catch(() => {
        if (!cancelled) setRoomError("Impossible de charger ce salon Watch Party.");
      });

    const es = new EventSource(`/api/watch-party/${code}/stream`);
    es.onopen = () => {
      if (!cancelled) setStreamConnected(true);
    };
    es.onerror = () => {
      if (!cancelled) setStreamConnected(false);
    };
    es.addEventListener("init", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as WatchPartyRoom;
        if (data?.roomCode) {
          setRoom(data);
          setMessages(Array.isArray(data.messages) ? data.messages : []);
          if (typeof data.viewerCount === "number") setViewerCount(data.viewerCount);
        }
      } catch {
        // ignore parse error
      }
    });
    es.addEventListener("sync", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as {
          season: number;
          episode: number;
          isPlaying: boolean;
          playbackSeconds: number;
          syncedAt: string;
          systemMessage?: WatchPartyMessage | null;
        };
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                season: data.season,
                episode: data.episode,
                isPlaying: data.isPlaying,
                playbackSeconds: data.playbackSeconds,
                syncedAt: data.syncedAt,
              }
            : prev,
        );
        if (data.systemMessage) {
          const sys = data.systemMessage;
          setMessages((prev) => (prev.some((m) => m.id === sys.id) ? prev : [...prev, sys]));
        }
      } catch {
        // ignore
      }
    });
    es.addEventListener("message", (evt) => {
      try {
        const msg = JSON.parse((evt as MessageEvent).data) as WatchPartyMessage;
        if (msg?.id) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      } catch {
        // ignore
      }
    });
    es.addEventListener("presence", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as { viewerCount?: number };
        if (typeof data.viewerCount === "number") setViewerCount(data.viewerCount);
      } catch {
        // ignore
      }
    });

    return () => {
      cancelled = true;
      es.close();
    };
  }, [search.room]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const syncedSeconds = useMemo(() => {
    if (!room) return 0;
    return computeSyncedPlaybackTime(
      room.playbackSeconds,
      room.isPlaying,
      new Date(room.syncedAt).getTime(),
      clockTick,
    );
  }, [room, clockTick]);

  const handleCreateRoom = async () => {
    const pick =
      selectedAnime ??
      (watchList[0]
        ? {
            animeId: watchList[0].animeId,
            title: watchList[0].title,
            coverImage: watchList[0].coverImage,
            season: 1,
            episode: watchList[0].episode || 1,
            totalEpisodes: watchList[0].totalEpisodes || 12,
          }
        : searchAnimeQuery.data?.media[0]
          ? {
              animeId: searchAnimeQuery.data.media[0].id,
              title: titleOf(searchAnimeQuery.data.media[0]),
              coverImage:
                searchAnimeQuery.data.media[0].coverImage.large ??
                searchAnimeQuery.data.media[0].coverImage.extraLarge ??
                null,
              season: 1,
              episode: 1,
              totalEpisodes: searchAnimeQuery.data.media[0].episodes ?? 12,
            }
          : null);

    if (!pick) {
      setRoomError("Choisis un animé pour ouvrir un salon.");
      return;
    }

    setCreating(true);
    setRoomError(null);
    try {
      const res = await fetch("/api/watch-party", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          animeId: pick.animeId,
          animeTitle: pick.title,
          coverImage: pick.coverImage,
          season: pick.season,
          episode: pick.episode,
          totalEpisodes: pick.totalEpisodes,
          hostName: activeProfile?.name ?? "Hôte Nocturia",
        }),
      });
      const json = (await res.json()) as { ok?: boolean; room?: WatchPartyRoom; error?: string };
      if (!res.ok || !json.ok || !json.room) {
        setRoomError(json.error ?? "Impossible de créer le salon.");
        return;
      }
      setRoom(json.room);
      setMessages(json.room.messages ?? []);
      void navigate({
        to: "/watch-party",
        search: { room: json.room.roomCode },
        replace: true,
      });
    } catch {
      setRoomError("Erreur réseau lors de la création du salon.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinInput);
    if (!code) return;
    void navigate({ to: "/watch-party", search: { room: code } });
  };

  const pushSync = useCallback(
    async (patch: {
      isPlaying?: boolean;
      playbackSeconds?: number;
      season?: number;
      episode?: number;
    }) => {
      if (!room) return;
      try {
        const res = await fetch(`/api/watch-party/${room.roomCode}/sync`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: JSON.stringify({
            isPlaying: patch.isPlaying ?? room.isPlaying,
            playbackSeconds: patch.playbackSeconds ?? syncedSeconds,
            season: patch.season ?? room.season,
            episode: patch.episode ?? room.episode,
            actorName: activeProfile?.name ?? "Hôte",
          }),
        });
        const json = (await res.json()) as { ok?: boolean; room?: WatchPartyRoom };
        if (json.ok && json.room) setRoom(json.room);
      } catch {
        // ignore transient errors
      }
    },
    [room, syncedSeconds, activeProfile?.name],
  );

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatInput.trim()) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/watch-party/${room.roomCode}/chat`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          content: chatInput.trim(),
          senderName: activeProfile?.name ?? "Invité",
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: WatchPartyMessage };
      if (json.ok && json.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === json.message!.id) ? prev : [...prev, json.message!],
        );
        setChatInput("");
      }
    } finally {
      setSendingChat(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!room || typeof window === "undefined") return;
    const url = `${window.location.origin}/watch-party?room=${room.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  const matchedHeiwa = heiwaResolution.data?.matched ? heiwaResolution.data.anime : null;
  const embedUrl = matchedHeiwa
    ? matchedHeiwa.type === "movie"
      ? `${HEIWA_ORIGIN}/embed/movie/${matchedHeiwa.tmdb}?site=${EMBED_SITE}`
      : `${HEIWA_ORIGIN}/embed/tv/${matchedHeiwa.tmdb}/${String(room?.season ?? 1).padStart(2, "0")}/${String(room?.episode ?? 1).padStart(2, "0")}?site=${EMBED_SITE}`
    : null;

  return (
    <div className="pb-16">
      <PageHeader eyebrow="Cinéma partagé" title="Watch Party">
        Regarde tes animés en synchronisation avec tes amis, bouclier anti-pub actif et chat en
        direct.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {!room ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            {/* Créer un salon */}
            <section className="rounded-2xl border border-white/[0.09] bg-surface p-6">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
                Nouveau salon
              </p>
              <h2 className="mt-1 font-serif text-2xl font-medium text-foreground">
                Lancer une séance synchronisée
              </h2>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Sélectionne un animé, puis partage le code du salon avec tes amis.
              </p>

              <div className="mt-4">
                <input
                  value={animeSearch}
                  onChange={(e) => setAnimeSearch(e.target.value)}
                  placeholder="Rechercher un animé à lancer (ex. Frieren, Jujutsu Kaisen…)"
                  aria-label="Rechercher un animé pour la Watch Party"
                  className="h-10 w-full rounded-xl border border-white/[0.12] bg-background/70 px-3.5 text-sm text-foreground outline-hidden focus:border-primary"
                />
              </div>

              {selectedAnime ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {selectedAnime.coverImage ? (
                      <img
                        src={selectedAnime.coverImage}
                        alt={selectedAnime.title}
                        referrerPolicy="no-referrer"
                        className="h-14 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate font-serif text-base font-medium text-foreground">
                        {selectedAnime.title}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        Saison {selectedAnime.season} · Épisode {selectedAnime.episode}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      Ép.
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={selectedAnime.episode}
                        onChange={(e) =>
                          setSelectedAnime((prev) =>
                            prev
                              ? { ...prev, episode: Math.max(1, Number(e.target.value) || 1) }
                              : prev,
                          )
                        }
                        className="h-8 w-16 rounded-lg border border-white/[0.12] bg-background px-2 text-center text-foreground"
                      />
                    </label>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {(searchAnimeQuery.data?.media ?? []).slice(0, 6).map((m) => {
                  const t = titleOf(m);
                  const cover = m.coverImage.large ?? m.coverImage.extraLarge ?? null;
                  const active = selectedAnime?.animeId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setSelectedAnime({
                          animeId: m.id,
                          title: t,
                          coverImage: cover,
                          season: 1,
                          episode: 1,
                          totalEpisodes: m.episodes ?? 12,
                        })
                      }
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-2 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-white/[0.08] bg-background/50 text-foreground/85 hover:border-white/25",
                      )}
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt={t}
                          referrerPolicy="no-referrer"
                          className="h-12 w-8 shrink-0 rounded-md object-cover"
                        />
                      ) : null}
                      <span className="line-clamp-2 text-xs font-medium">{t}</span>
                    </button>
                  );
                })}
              </div>

              {roomError ? <p className="mt-3 text-xs text-destructive">{roomError}</p> : null}

              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateRoom()}
                data-testid="create-watch-party-btn"
                className="nx-gradient-btn mt-5 inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {creating ? "Création du salon…" : "Ouvrir le salon Watch Party"}
              </button>
            </section>

            {/* Rejoindre un salon existant */}
            <section className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-surface p-6">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
                  Rejoindre
                </p>
                <h2 className="mt-1 font-serif text-2xl font-medium text-foreground">
                  Entrer un code de salon
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Un ami a déjà ouvert une séance ? Saisis son code à 6 caractères pour rejoindre le
                  lecteur synchronisé et le chat en direct.
                </p>

                <form onSubmit={handleJoinRoom} className="mt-5 flex gap-2">
                  <input
                    value={joinInput}
                    onChange={(e) =>
                      setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                    }
                    placeholder="Ex. N8K4P2"
                    aria-label="Code du salon Watch Party"
                    maxLength={8}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-background/70 px-4 font-mono text-sm uppercase tracking-[0.2em] text-foreground outline-hidden focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={joinInput.trim().length < 6}
                    className="nx-gradient-btn h-11 shrink-0 rounded-xl px-5 text-xs font-semibold disabled:opacity-45"
                  >
                    Rejoindre
                  </button>
                </form>
              </div>

              <div className="mt-8 border-t border-white/[0.08] pt-4 text-xs text-muted-foreground">
                <p className="flex items-center gap-2 font-medium text-foreground">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Protection anti-pub activée pour tous les participants
                </p>
                <p className="mt-1">
                  L'horloge partagée synchronise l'épisode, la pause et le repère temporel en temps
                  réel via Server-Sent Events.
                </p>
              </div>
            </section>
          </div>
        ) : (
          /* ——— SALON ACTIF ——— */
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-4">
              {/* Barre supérieure du salon */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-surface px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span className="font-semibold text-primary">SALON {room.roomCode}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-foreground tabular-nums">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      {viewerCount} présent{viewerCount > 1 ? "s" : ""}
                    </span>
                    <span>·</span>
                    <span className={streamConnected ? "text-emerald-300" : "text-amber-300"}>
                      {streamConnected ? "Synchro en direct" : "Reconnexion…"}
                    </span>
                  </div>
                  <h2 className="mt-0.5 truncate font-serif text-xl font-medium text-foreground">
                    <Link
                      to="/anime/$id"
                      params={{ id: String(room.animeId) }}
                      search={{ season: undefined, episode: room.episode }}
                      className="hover:text-primary"
                    >
                      {room.animeTitle}
                    </Link>
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setAdShieldLevel((prev) => (prev === "strict" ? "off" : "strict"))
                    }
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                      adShieldLevel === "strict"
                        ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                        : "border-white/[0.12] bg-white/[0.04] text-muted-foreground",
                    )}
                  >
                    {adShieldLevel === "strict" ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <ShieldOff className="h-3.5 w-3.5" />
                    )}
                    {adShieldLevel === "strict" ? "Anti-Pub actif" : "Anti-Pub Off"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    {copiedInvite ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedInvite ? "Lien copié !" : "Inviter des amis"}
                  </button>
                </div>
              </div>

              {/* Lecteur HeiwaStream sandboxé */}
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.12] bg-black">
                {embedUrl ? (
                  <iframe
                    key={`${embedUrl}#${adShieldLevel}`}
                    src={embedUrl}
                    title={room.animeTitle}
                    sandbox={buildHeiwaIframeSandbox(adShieldLevel)}
                    referrerPolicy="origin"
                    allow="autoplay; fullscreen; picture-in-picture"
                    className="block h-full w-full border-0 bg-[#09090d]"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                    <Tv className="h-8 w-8 text-primary" />
                    <p>
                      {heiwaResolution.isLoading || activeAnimeDetail.isLoading
                        ? "Chargement du flux vidéo protégé…"
                        : "Source vidéo directe indisponible pour cet animé — utilise le chronomètre synchronisé ci-dessous."}
                    </p>
                  </div>
                )}
              </div>

              {/* Pupitre de synchronisation partagée */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-surface px-4 py-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void pushSync({ isPlaying: !room.isPlaying })}
                    data-testid="wp-play-toggle"
                    className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    {room.isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause groupe
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" /> Play groupe
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void pushSync({ playbackSeconds: Math.max(0, syncedSeconds - 15) })
                    }
                    aria-label="Reculer de 15 secondes"
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 font-mono text-xs text-foreground hover:bg-white/[0.08]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => void pushSync({ playbackSeconds: syncedSeconds + 15 })}
                    aria-label="Avancer de 15 secondes"
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 font-mono text-xs text-foreground hover:bg-white/[0.08]"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> +15s
                  </button>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span className="rounded-lg border border-white/[0.1] bg-background/70 px-3 py-1.5 text-sm font-semibold text-primary">
                    {formatPlaybackClock(syncedSeconds)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={room.episode <= 1}
                      onClick={() =>
                        void pushSync({
                          episode: Math.max(1, room.episode - 1),
                          playbackSeconds: 0,
                        })
                      }
                      aria-label="Épisode précédent"
                      className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-foreground disabled:opacity-40"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 text-muted-foreground">
                      S{room.season} · Ép. {room.episode}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void pushSync({ episode: room.episode + 1, playbackSeconds: 0 })
                      }
                      aria-label="Épisode suivant"
                      className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-foreground"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Chat temps réel du salon */}
            <aside className="flex h-[540px] flex-col rounded-2xl border border-white/[0.09] bg-surface lg:h-[640px]">
              <div className="border-b border-white/[0.08] px-4 py-3">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
                  Chat du salon
                </p>
                <p className="text-xs text-muted-foreground">
                  Hôte : {room.hostName} · Réactions en direct
                </p>
              </div>

              <div ref={chatScrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Aucun message pour le moment. Dis bonjour au salon !
                  </p>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-white/[0.06] bg-background/55 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "text-xs font-semibold",
                            msg.messageType === "system" ? "text-muted-foreground" : "text-primary",
                          )}
                        >
                          {msg.senderName}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-xs leading-relaxed text-foreground/90">
                        {msg.content}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 border-t border-white/[0.08] p-3"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Écrire un message…"
                  aria-label="Message du chat Watch Party"
                  maxLength={400}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-background/70 px-3 text-xs text-foreground outline-hidden focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatInput.trim()}
                  aria-label="Envoyer"
                  data-testid="wp-chat-send"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
