import { useEffect, useState } from "react";
import { Check, Copy, Download, Trash2, Upload } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { clearAllAnimeNotes, getAnimeNoteCount } from "@/lib/anime-notes";
import { clearRecentlyViewed, useNocturiaExtras } from "@/lib/nocturia-extras";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

const RECENT_SEARCHES_KEY = "nocturia.recent_searches";

function getRecentSearchCount(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function SegmentedChoice<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{label}</p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1 rounded-full border border-white/12 bg-black/25 p-1 backdrop-blur-md"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "min-h-[40px] flex-1 whitespace-nowrap rounded-full px-3.5 py-2 text-xs transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
                active
                  ? "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.65)]"
                  : "font-medium text-white/70 hover:bg-white/[0.08] hover:text-white",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SettingSwitchRow({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-[64px] items-center justify-between gap-5 py-4 first:pt-1 last:pb-1">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={title} />
    </div>
  );
}

export function BackupControls() {
  const { preferences, importPreferencesJson } = useThemePreferences();
  const [copied, setCopied] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [importStatus, setImportStatus] = useState<"idle" | "ok" | "error">("idle");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(preferences, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(preferences, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-parametres.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const ok = importPreferencesJson(draft.trim());
    setImportStatus(ok ? "ok" : "error");
    if (ok) {
      setDraft("");
      window.setTimeout(() => {
        setImportOpen(false);
        setImportStatus("idle");
      }, 1200);
    }
  };

  const glassBtn =
    "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-white/14 bg-white/[0.06] px-4 text-xs font-medium text-white/85 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.12] hover:text-white active:scale-[0.98]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => void handleCopy()} className={glassBtn}>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? "Copié" : "Copier mes réglages"}
        </button>
        <button type="button" onClick={handleDownload} className={glassBtn}>
          <Download className="h-3.5 w-3.5" />
          Télécharger (.json)
        </button>
        <button
          type="button"
          onClick={() => {
            setImportOpen((o) => !o);
            setImportStatus("idle");
          }}
          aria-expanded={importOpen}
          className={cn(glassBtn, importOpen && "border-white/35 bg-white/[0.14] text-white")}
        >
          <Upload className="h-3.5 w-3.5" />
          Importer
        </button>
      </div>

      {importOpen ? (
        <div className="space-y-3 border-t border-white/[0.08] pt-4">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            aria-label="Contenu JSON des réglages à importer"
            placeholder="Colle ici le texte JSON exporté depuis un autre appareil…"
            className="w-full resize-none rounded-2xl border border-white/12 bg-black/30 p-3.5 font-mono text-xs text-white placeholder:text-white/40 outline-hidden transition-colors focus:border-white/35"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={cn(
                "text-xs",
                importStatus === "ok"
                  ? "text-emerald-300"
                  : importStatus === "error"
                    ? "text-rose-300"
                    : "text-white/60",
              )}
            >
              {importStatus === "ok"
                ? "Réglages importés avec succès."
                : importStatus === "error"
                  ? "Format JSON invalide. Vérifie le texte collé."
                  : "Les réglages s'appliquent immédiatement."}
            </span>
            <button
              type="button"
              onClick={handleImport}
              disabled={!draft.trim()}
              className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-[#f5f0e6] px-5 text-xs font-semibold text-[#111318] transition-all hover:bg-white active:scale-[0.98] disabled:opacity-40"
            >
              Appliquer
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LocalDataControls() {
  const extras = useNocturiaExtras();
  const [notesCount, setNotesCount] = useState(0);
  const [searchCount, setSearchCount] = useState(0);
  const [clearedNotes, setClearedNotes] = useState(false);
  const [clearedSearches, setClearedSearches] = useState(false);
  const [clearedRecent, setClearedRecent] = useState(false);

  const refreshCounts = () => {
    setNotesCount(getAnimeNoteCount());
    setSearchCount(getRecentSearchCount());
  };

  useEffect(() => {
    refreshCounts();
    window.addEventListener("nocturia:anime-notes-changed", refreshCounts);
    return () => window.removeEventListener("nocturia:anime-notes-changed", refreshCounts);
  }, []);

  const handleClearSearches = () => {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    setSearchCount(0);
    setClearedSearches(true);
    window.setTimeout(() => setClearedSearches(false), 2000);
  };

  const handleClearNotes = () => {
    clearAllAnimeNotes();
    setNotesCount(0);
    setClearedNotes(true);
    window.setTimeout(() => setClearedNotes(false), 2000);
  };

  const handleClearRecent = () => {
    clearRecentlyViewed();
    setClearedRecent(true);
    window.setTimeout(() => setClearedRecent(false), 2000);
  };

  const actionBtn =
    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/14 bg-white/[0.06] px-4 text-xs font-medium text-white/85 transition-all hover:border-white/30 hover:bg-white/[0.12] hover:text-white active:scale-[0.98] disabled:opacity-35";

  return (
    <div className="divide-y divide-white/[0.08]">
      <div className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Animés récemment consultés
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
            {extras.recentlyViewed.length === 0
              ? "Aucun animé consulté récemment"
              : `${extras.recentlyViewed.length} fiche${extras.recentlyViewed.length > 1 ? "s" : ""} mémorisée${extras.recentlyViewed.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearRecent}
          disabled={extras.recentlyViewed.length === 0 && !clearedRecent}
          className={actionBtn}
        >
          {clearedRecent ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedRecent ? "Effacé" : "Effacer"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Recherches récentes
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
            {searchCount === 0
              ? "Aucune recherche enregistrée"
              : `${searchCount} recherche${searchCount > 1 ? "s" : ""} mémorisée${searchCount > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearSearches}
          disabled={searchCount === 0 && !clearedSearches}
          className={actionBtn}
        >
          {clearedSearches ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedSearches ? "Effacé" : "Effacer"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            Notes personnelles
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
            {notesCount === 0
              ? "Aucune note enregistrée sur cet appareil"
              : `${notesCount} fiche${notesCount > 1 ? "s" : ""} notée${notesCount > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearNotes}
          disabled={notesCount === 0 && !clearedNotes}
          className={actionBtn}
        >
          {clearedNotes ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedNotes ? "Effacé" : "Vider"}
        </button>
      </div>
    </div>
  );
}
