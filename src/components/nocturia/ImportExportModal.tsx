"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { useProfile, type WatchListEntry, type WatchStatus } from "@/lib/profiles";
import {
  exportWatchListCsv,
  exportWatchListMarkdown,
  parseAniListJson,
  parseMalXml,
} from "@/lib/nocturia-tools";
import { cn } from "@/lib/utils";

interface ImportExportModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: "anilist" | "import" | "export";
}

interface AniListPulledEntry {
  animeId: number;
  title: string;
  coverImage: string | null;
  status: WatchStatus;
  episode: number;
  totalEpisodes: number;
}

export function ImportExportModal({
  open,
  onClose,
  initialTab = "anilist",
}: ImportExportModalProps) {
  const { activeProfileId, watchList, addToWatchList, updateWatchEntry } = useProfile();
  const [tab, setTab] = useState<"anilist" | "import" | "export">(initialTab);
  const [anilistUser, setAnilistUser] = useState("");
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setSyncError(null);
    setSyncMessage(null);
    setImportStatus(null);
    void fetch("/api/anilist-sync/status", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            oauthConfigured?: boolean;
            connection?: { anilist_username?: string } | null;
          } | null,
        ) => {
          if (!data) return;
          setOauthConfigured(Boolean(data.oauthConfigured));
          if (data.connection?.anilist_username) {
            setConnectedName(data.connection.anilist_username);
            setAnilistUser((prev) => prev || data.connection?.anilist_username || "");
          }
        },
      )
      .catch(() => {});
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const existingIds = new Set(watchList.map((w) => w.animeId));

  const mergeEntriesIntoWatchList = async (entries: readonly AniListPulledEntry[]) => {
    let added = 0;
    let updated = 0;
    for (const item of entries.slice(0, 150)) {
      if (!item.animeId || item.animeId <= 0) continue;
      if (existingIds.has(item.animeId)) {
        await updateWatchEntry(item.animeId, {
          status: item.status,
          episode: item.episode,
          totalEpisodes: item.totalEpisodes || 12,
        });
        updated += 1;
      } else {
        await addToWatchList({
          animeId: item.animeId,
          title: item.title,
          coverImage: item.coverImage,
          status: item.status,
          episode: item.episode,
          totalEpisodes: item.totalEpisodes || 12,
          language: "VOSTFR",
          isFavorite: item.status === "Favoris",
        });
        existingIds.add(item.animeId);
        added += 1;
      }
    }
    return { added, updated };
  };

  const handleAniListPull = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = anilistUser.trim();
    if (!clean) return;
    if (!activeProfileId) {
      setSyncError("Sélectionne un profil Nocturia avant d'importer.");
      return;
    }
    setSyncLoading(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/anilist-sync/pull", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: clean }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        entries?: AniListPulledEntry[];
        username?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setSyncError(json?.error ?? "Impossible de synchroniser ce compte AniList.");
        return;
      }
      const entries = json.entries ?? [];
      if (entries.length === 0) {
        setSyncMessage(`Aucun animé public trouvé pour ${clean}.`);
        return;
      }
      const { added, updated } = await mergeEntriesIntoWatchList(entries);
      setConnectedName(json.username ?? clean);
      setSyncMessage(
        `Synchronisation terminée : ${added} ajouté${added > 1 ? "s" : ""}, ${updated} mis à jour.`,
      );
    } catch {
      setSyncError("Erreur réseau lors de la connexion à AniList.");
    } finally {
      setSyncLoading(false);
    }
  };

  const handleFileImport = async (file: File | null) => {
    if (!file) return;
    if (!activeProfileId) {
      setImportStatus("Sélectionne un profil Nocturia avant d'importer un fichier.");
      return;
    }
    setImportStatus("Lecture du fichier…");
    try {
      const text = await file.text();
      const isXml = file.name.toLowerCase().endsWith(".xml") || text.trim().startsWith("<");
      const parsed = isXml ? parseMalXml(text) : parseAniListJson(text);
      if (parsed.length === 0) {
        setImportStatus(
          "Aucune entrée reconnue. Vérifie le format MAL (.xml) ou AniList/Nocturia (.json).",
        );
        return;
      }
      const withId = parsed
        .filter((item) => item.anilistId && item.anilistId > 0)
        .map((item) => ({
          animeId: item.anilistId!,
          title: item.title,
          coverImage: null,
          status: item.status,
          episode: item.episode,
          totalEpisodes: item.totalEpisodes || 12,
        }));
      if (withId.length === 0) {
        setImportStatus(
          `${parsed.length} titres lus depuis MAL XML. Utilise la synchro AniList (onglet 1) pour associer automatiquement les fiches et affiches.`,
        );
        return;
      }
      const { added, updated } = await mergeEntriesIntoWatchList(withId);
      setImportStatus(
        `Import terminé : ${added} ajouté${added > 1 ? "s" : ""}, ${updated} mis à jour.`,
      );
    } catch {
      setImportStatus("Impossible de lire ce fichier.");
    }
  };

  const downloadBlob = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyText = async () => {
    const totalEp = watchList.reduce((acc, e) => acc + Math.max(0, e.episode), 0);
    const lines = [
      `Ma Liste Nocturia (${watchList.length} animés · ${totalEp} épisodes vus)`,
      ...watchList.map(
        (e: WatchListEntry) =>
          `• ${e.title} [${e.status}] — Ép. ${e.episode}/${e.totalEpisodes || "?"}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importer, exporter ou synchroniser Ma Liste"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/58 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-[28px] border border-white/20 bg-[#121624]/72 p-6 text-white shadow-[0_32px_90px_-18px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/55">
              Bibliothèque &amp; Synchro
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-[-0.02em] text-white">
              Importer / Exporter
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/16 bg-white/[0.08] text-white/75 transition-all hover:border-white/30 hover:bg-white/[0.16] hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex gap-1.5 rounded-full border border-white/14 bg-white/[0.06] p-1">
          {(
            [
              { id: "anilist", label: "Synchro AniList" },
              { id: "import", label: "Importer fichier" },
              { id: "export", label: "Exporter" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "h-9 flex-1 rounded-full text-xs transition-all",
                tab === t.id
                  ? "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.55)]"
                  : "font-medium text-white/72 hover:text-white",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "anilist" ? (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-white/65">
              Importe automatiquement toute ta liste AniList (statuts, épisodes vus et affiches) en
              saisissant ton pseudo public AniList.
              {connectedName ? ` Dernier compte synchronisé : ${connectedName}.` : ""}
            </p>
            <form onSubmit={handleAniListPull} className="flex gap-2">
              <input
                value={anilistUser}
                onChange={(e) => setAnilistUser(e.target.value)}
                placeholder="Pseudo AniList (ex. MonPseudo)"
                aria-label="Pseudo AniList"
                maxLength={60}
                className="h-11 min-w-0 flex-1 rounded-full border border-white/16 bg-white/[0.07] px-4 text-xs text-white placeholder:text-white/42 outline-hidden transition-colors focus:border-white/38"
              />
              <button
                type="submit"
                disabled={syncLoading || !anilistUser.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#f5f0e6] px-5 text-xs font-semibold text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] transition-all hover:bg-white active:scale-[0.98] disabled:opacity-45"
              >
                {syncLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Synchroniser
              </button>
            </form>

            {oauthConfigured ? (
              <a
                href="/api/anilist-sync/oauth/start"
                className="flex items-center justify-between rounded-2xl border border-white/14 bg-white/[0.06] px-4 py-3 text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.11]"
              >
                <span>Connecter via AniList OAuth (synchro comptes privés)</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#f5f0e6]" />
              </a>
            ) : null}

            {syncError ? <p className="text-xs text-rose-300">{syncError}</p> : null}
            {syncMessage ? <p className="text-xs text-emerald-300">{syncMessage}</p> : null}
          </div>
        ) : null}

        {tab === "import" ? (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-white/65">
              Charge un export JSON Nocturia, AniList MediaListCollection ou un export XML
              MyAnimeList pour fusionner tes animés dans ton profil actif.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.xml"
              className="hidden"
              onChange={(e) => void handleFileImport(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/22 bg-white/[0.04] px-4 py-8 text-center transition-colors hover:border-white/45 hover:bg-white/[0.09]"
            >
              <FileUp className="h-6 w-6 text-[#f5f0e6]" />
              <span className="text-sm font-medium text-white">
                Choisir un fichier .json ou .xml
              </span>
              <span className="text-xs text-white/55">
                Nocturia JSON · AniList JSON · MyAnimeList XML
              </span>
            </button>
            {importStatus ? <p className="text-xs text-white/90">{importStatus}</p> : null}
          </div>
        ) : null}

        {tab === "export" ? (
          <div className="mt-5 space-y-3">
            <p className="text-xs text-white/65">
              Sauvegarde ou partage ta liste actuelle ({watchList.length} animés).
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.07] text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
              >
                {copiedText ? (
                  <Check className="h-4 w-4 text-emerald-300" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedText ? "Copiée !" : "Copier en texte"}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    JSON.stringify(watchList, null, 2),
                    "application/json",
                    "nocturia-ma-liste.json",
                  )
                }
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.07] text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
              >
                <Download className="h-4 w-4" />
                Télécharger JSON
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    exportWatchListCsv(watchList),
                    "text/csv;charset=utf-8",
                    "nocturia-ma-liste.csv",
                  )
                }
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.07] text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
              >
                <Download className="h-4 w-4" />
                Télécharger CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    exportWatchListMarkdown(watchList),
                    "text/markdown;charset=utf-8",
                    "nocturia-ma-liste.md",
                  )
                }
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.07] text-xs font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
              >
                <Upload className="h-4 w-4" />
                Télécharger Markdown
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
