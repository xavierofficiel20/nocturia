import { memo, useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Info,
  Lightbulb,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { isSafeInternalRoute, safeExternalUrl } from "@/lib/ai-tools-engine";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- Palette sûre */

export type AiColorName =
  "rouge" | "vert" | "bleu" | "violet" | "jaune" | "orange" | "rose" | "cyan" | "gris" | "blanc";

const COLOR_ALIASES: Record<string, AiColorName> = {
  rouge: "rouge",
  red: "rouge",
  crimson: "rouge",
  danger: "rouge",
  error: "rouge",
  vert: "vert",
  green: "vert",
  emerald: "vert",
  jade: "vert",
  success: "vert",
  ok: "vert",
  bleu: "bleu",
  blue: "bleu",
  sky: "bleu",
  ocean: "bleu",
  info: "bleu",
  violet: "violet",
  purple: "violet",
  indigo: "violet",
  primary: "violet",
  accent: "violet",
  jaune: "jaune",
  yellow: "jaune",
  gold: "jaune",
  or: "jaune",
  amber: "jaune",
  warning: "jaune",
  orange: "orange",
  braise: "orange",
  rose: "rose",
  pink: "rose",
  sakura: "rose",
  magenta: "rose",
  cyan: "cyan",
  teal: "cyan",
  turquoise: "cyan",
  aqua: "cyan",
  gris: "gris",
  gray: "gris",
  grey: "gris",
  muted: "gris",
  blanc: "blanc",
  white: "blanc",
};

const TEXT_COLOR_CLASSES: Record<AiColorName, string> = {
  rouge: "text-rose-400",
  vert: "text-emerald-400",
  bleu: "text-sky-400",
  violet: "text-violet-300",
  jaune: "text-amber-300",
  orange: "text-orange-400",
  rose: "text-pink-400",
  cyan: "text-cyan-300",
  gris: "text-zinc-400",
  blanc: "text-foreground",
};

const BADGE_COLOR_CLASSES: Record<AiColorName, string> = {
  rouge: "border-rose-400/25 bg-rose-500/12 text-rose-300",
  vert: "border-emerald-400/25 bg-emerald-500/12 text-emerald-300",
  bleu: "border-sky-400/25 bg-sky-500/12 text-sky-300",
  violet: "border-violet-400/30 bg-violet-500/14 text-violet-200",
  jaune: "border-amber-400/25 bg-amber-500/12 text-amber-200",
  orange: "border-orange-400/25 bg-orange-500/12 text-orange-300",
  rose: "border-pink-400/25 bg-pink-500/12 text-pink-300",
  cyan: "border-cyan-400/25 bg-cyan-500/12 text-cyan-200",
  gris: "border-white/15 bg-white/[0.06] text-zinc-300",
  blanc: "border-white/20 bg-white/[0.09] text-foreground",
};

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const GRADIENT_COLOR_HEX: Record<AiColorName, string> = {
  rouge: "#fb7185",
  vert: "#34d399",
  bleu: "#38bdf8",
  violet: "#c084fc",
  jaune: "#fcd34d",
  orange: "#fb923c",
  rose: "#f472b6",
  cyan: "#67e8f9",
  gris: "#a1a1aa",
  blanc: "#f4f2f8",
};

const GRADIENT_PRESETS: Record<string, readonly string[]> = {
  rainbow: ["#fb7185", "#fb923c", "#fcd34d", "#34d399", "#38bdf8", "#c084fc"],
  "arc-en-ciel": ["#fb7185", "#fb923c", "#fcd34d", "#34d399", "#38bdf8", "#c084fc"],
  gemini: ["#60a5fa", "#a78bfa", "#f472b6", "#fbbf24"],
  sunset: ["#fb7185", "#fb923c", "#fcd34d"],
  ocean: ["#38bdf8", "#2dd4bf", "#818cf8"],
  sakura: ["#f472b6", "#fda4af", "#c084fc"],
  cyber: ["#22d3ee", "#a3e635"],
  aurora: ["#34d399", "#38bdf8", "#a78bfa"],
  fire: ["#ef4444", "#f97316", "#facc15"],
  feu: ["#ef4444", "#f97316", "#facc15"],
};

function resolveSingleGradientHex(token: string): string | null {
  const cleaned = token.trim().toLowerCase();
  const named = COLOR_ALIASES[cleaned];
  if (named) return GRADIENT_COLOR_HEX[named];
  if (HEX_COLOR_RE.test(cleaned)) return cleaned;
  return null;
}

export function resolveSafeGradient(rawGradient: string): string {
  const cleaned = rawGradient.trim().toLowerCase();
  const preset = GRADIENT_PRESETS[cleaned];
  if (preset) {
    return `linear-gradient(90deg, ${preset.join(", ")})`;
  }
  const stops = cleaned
    .split(/[-,]/)
    .map((part) => resolveSingleGradientHex(part))
    .filter((hex): hex is string => Boolean(hex))
    .slice(0, 6);
  if (stops.length >= 2) {
    return `linear-gradient(90deg, ${stops.join(", ")})`;
  }
  if (stops.length === 1) {
    return `linear-gradient(90deg, ${stops[0]}, #c084fc)`;
  }
  return "linear-gradient(90deg, #60a5fa, #c084fc, #f472b6)";
}

export function resolveSafeColor(rawColor: string): {
  className?: string;
  hex?: string;
} {
  const cleaned = rawColor.trim().toLowerCase();
  const named = COLOR_ALIASES[cleaned];
  if (named) return { className: TEXT_COLOR_CLASSES[named] };
  if (HEX_COLOR_RE.test(cleaned)) return { hex: cleaned };
  return { className: "text-primary" };
}

export function resolveSafeBadgeColor(rawColor: string): string {
  const cleaned = rawColor.trim().toLowerCase();
  const named = COLOR_ALIASES[cleaned];
  return named ? BADGE_COLOR_CLASSES[named] : BADGE_COLOR_CLASSES.violet;
}

/* ---------------------------------------------------------------- Types & Props */

export interface AiRichMarkdownProps {
  text: string;
  className?: string;
  onRenderAnimeLink?: (animeId: number, key: string) => React.ReactNode;
  onRenderInternalLink?: (href: string, children: React.ReactNode, key: string) => React.ReactNode;
}

/* ---------------------------------------------------------------- Rendu inline */

const INLINE_PATTERN = new RegExp(
  [
    // 1. Balises de couleur explicites : {color:vert}...{/color} ou {c:rouge}...{/c}
    String.raw`\{(?:color|c):([a-zA-Z0-9_-]+|#[0-9a-fA-F]{3,6})\}([\s\S]*?)\{\/(?:color|c)\}`,
    // 2. Surlignage / badge coloré : {bg:amber}...{/bg} ou {badge:emerald}...{/badge}
    String.raw`\{(?:bg|badge):([a-zA-Z0-9_-]+)\}([\s\S]*?)\{\/(?:bg|badge)\}`,
    // 3. Dégradé de texte sûr : {gradient:bleu-violet}...{/gradient} ou {grad:gemini}...{/grad}
    String.raw`\{(?:gradient|grad):([a-zA-Z0-9_#,-]+)\}([\s\S]*?)\{\/(?:gradient|grad)\}`,
    // 4. Syntaxe courte ::vert[texte]
    String.raw`::([a-zA-Z_-]+)\[([^\]]+)\]`,
    // 5. Balises HTML simples sûres converties en JSX : <span style="color:..."> ou <font color="..."> ou <mark>
    String.raw`<span\b[^>]*style=["'][^"']*color\s*:\s*(#[0-9a-fA-F]{3,6}|[a-zA-Z]+)[^"']*["'][^>]*>([\s\S]*?)<\/span>`,
    String.raw`<font\b[^>]*color=["'](#[0-9a-fA-F]{3,6}|[a-zA-Z]+)["'][^>]*>([\s\S]*?)<\/font>`,
    String.raw`<mark>([\s\S]*?)<\/mark>`,
    // 6. Références internes Nocturia [anime:123]
    String.raw`\[anime:(\d+)\]`,
    // 7. Liens Markdown [label](url) (gère une paire de parenthèses imbriquées comme Wikipédia)
    String.raw`\[([^\]\n]+)\]\(((?:[^()\s]+|\([^()\s]*\))+)\)`,
    // 8. Code inline `code`
    "`([^`\\n]+)`",
    // 9. Surlignage ==texte==
    String.raw`==([^=\n]+)==`,
    // 10. Gras + Italique ***texte***
    String.raw`\*\*\*([^*]+?)\*\*\*`,
    // 11. Gras **texte** ou __texte__
    String.raw`\*\*([^*]+?)\*\*`,
    String.raw`__([^_]+?)__`,
    // 12. Barré ~~texte~~
    String.raw`~~([^~]+?)~~`,
    // 13. Italique *texte*
    String.raw`\*([^*\n]+?)\*`,
  ].join("|"),
  "g",
);

interface RenderInlineOptions {
  keyPrefix: string;
  depth?: number;
  onRenderAnimeLink?: (animeId: number, key: string) => React.ReactNode;
  onRenderInternalLink?: (href: string, children: React.ReactNode, key: string) => React.ReactNode;
}

export function renderMarkdownInline(
  text: string,
  options: RenderInlineOptions,
): React.ReactNode[] {
  const depth = options.depth ?? 0;
  if (depth > 4 || !text) return text ? [text] : [];

  const nodes: React.ReactNode[] = [];
  const regex = new RegExp(INLINE_PATTERN.source, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  const recurse = (inner: string, subKey: string) =>
    renderMarkdownInline(inner, { ...options, keyPrefix: subKey, depth: depth + 1 });

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const key = `${options.keyPrefix}-${idx++}`;

    if (match[1] !== undefined && match[2] !== undefined) {
      // {color:...}...{/color}
      const resolved = resolveSafeColor(match[1]);
      nodes.push(
        <span
          key={key}
          className={cn("font-medium", resolved.className)}
          style={resolved.hex ? { color: resolved.hex } : undefined}
        >
          {recurse(match[2], key)}
        </span>,
      );
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // {bg:...}...{/bg} ou {badge:...}...{/badge}
      nodes.push(
        <span
          key={key}
          className={cn(
            "mx-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[0.88em] font-medium leading-tight",
            resolveSafeBadgeColor(match[3]),
          )}
        >
          {recurse(match[4], key)}
        </span>,
      );
    } else if (match[5] !== undefined && match[6] !== undefined) {
      // {gradient:...}...{/gradient}
      const gradientCss = resolveSafeGradient(match[5]);
      nodes.push(
        <span
          key={key}
          className="bg-[image:var(--nx-ai-grad)] bg-clip-text font-semibold text-transparent"
          style={{ "--nx-ai-grad": gradientCss } as React.CSSProperties}
        >
          {recurse(match[6], key)}
        </span>,
      );
    } else if (match[7] !== undefined && match[8] !== undefined) {
      // ::couleur[texte]
      const resolved = resolveSafeColor(match[7]);
      nodes.push(
        <span
          key={key}
          className={cn("font-medium", resolved.className)}
          style={resolved.hex ? { color: resolved.hex } : undefined}
        >
          {recurse(match[8], key)}
        </span>,
      );
    } else if (match[9] !== undefined && match[10] !== undefined) {
      // <span style="color:...">...</span>
      const resolved = resolveSafeColor(match[9]);
      nodes.push(
        <span
          key={key}
          className={cn("font-medium", resolved.className)}
          style={resolved.hex ? { color: resolved.hex } : undefined}
        >
          {recurse(match[10], key)}
        </span>,
      );
    } else if (match[11] !== undefined && match[12] !== undefined) {
      // <font color="...">...</font>
      const resolved = resolveSafeColor(match[11]);
      nodes.push(
        <span
          key={key}
          className={cn("font-medium", resolved.className)}
          style={resolved.hex ? { color: resolved.hex } : undefined}
        >
          {recurse(match[12], key)}
        </span>,
      );
    } else if (match[13] !== undefined) {
      // <mark>...</mark>
      nodes.push(
        <mark key={key} className="rounded bg-amber-400/18 px-1 py-0.5 font-medium text-amber-200">
          {recurse(match[13], key)}
        </mark>,
      );
    } else if (match[14] !== undefined) {
      // [anime:123]
      const animeId = Number(match[14]);
      if (options.onRenderAnimeLink) {
        nodes.push(options.onRenderAnimeLink(animeId, key));
      } else {
        nodes.push(
          <a
            key={key}
            href={`/anime/${animeId}`}
            className="mx-0.5 inline-flex items-center gap-0.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
          >
            Voir la fiche
            <ArrowUpRight className="h-3 w-3" />
          </a>,
        );
      }
    } else if (match[15] !== undefined && match[16] !== undefined) {
      // [label](url)
      const label = match[15];
      const rawUrl = match[16];
      const safeExt = safeExternalUrl(rawUrl);
      if (safeExt) {
        nodes.push(
          <a
            key={key}
            href={safeExt}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-0.5 font-medium text-sky-300 underline decoration-sky-400/40 underline-offset-4 transition-colors hover:text-sky-200 hover:decoration-sky-300"
          >
            <span>{recurse(label, key)}</span>
            <ArrowUpRight className="h-3 w-3 shrink-0" />
          </a>,
        );
      } else if (isSafeInternalRoute(rawUrl)) {
        const inner = recurse(label, key);
        if (options.onRenderInternalLink) {
          nodes.push(options.onRenderInternalLink(rawUrl, inner, key));
        } else {
          nodes.push(
            <a
              key={key}
              href={rawUrl}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
            >
              {inner}
            </a>,
          );
        }
      } else {
        nodes.push(label);
      }
    } else if (match[17] !== undefined) {
      // `code`
      nodes.push(
        <code
          key={key}
          className="rounded-md border border-white/[0.08] bg-white/[0.07] px-1.5 py-0.5 font-mono text-[0.84em] text-cyan-200"
        >
          {match[17]}
        </code>,
      );
    } else if (match[18] !== undefined) {
      // ==surlignage==
      nodes.push(
        <mark key={key} className="rounded bg-amber-400/18 px-1 py-0.5 font-medium text-amber-200">
          {recurse(match[18], key)}
        </mark>,
      );
    } else if (match[19] !== undefined) {
      // ***gras italique***
      nodes.push(
        <strong key={key} className="font-semibold italic text-foreground">
          {recurse(match[19], key)}
        </strong>,
      );
    } else if (match[20] !== undefined || match[21] !== undefined) {
      // **gras** ou __gras__
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {recurse(match[20] ?? match[21] ?? "", key)}
        </strong>,
      );
    } else if (match[22] !== undefined) {
      // ~~barré~~
      nodes.push(
        <del key={key} className="text-muted-foreground/75 line-through">
          {recurse(match[22], key)}
        </del>,
      );
    } else if (match[23] !== undefined) {
      // *italique*
      nodes.push(
        <em key={key} className="italic text-foreground/95">
          {recurse(match[23], key)}
        </em>,
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/* ---------------------------------------------------------------- Blocs */

type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4; content: string }
  | { type: "code"; lang: string; content: string }
  | { type: "hr" }
  | {
      type: "table";
      headers: string[];
      alignments: Array<"left" | "center" | "right">;
      rows: string[][];
    }
  | {
      type: "callout";
      variant: "note" | "tip" | "important" | "warning" | "caution" | "success";
      title: string;
      lines: string[];
    }
  | { type: "blockquote"; lines: string[] }
  | {
      type: "list";
      ordered: boolean;
      items: Array<{ text: string; checked?: boolean }>;
    }
  | { type: "paragraph"; lines: string[] };

const CALLOUT_HEADER_RE =
  /^\[!(NOTE|INFO|TIP|ASTUCE|IMPORTANT|WARNING|ATTENTION|CAUTION|ALERTE|SUCCESS|SUCCES)\]\s*(.*)$/i;

function normalizeCalloutVariant(
  raw: string,
): "note" | "tip" | "important" | "warning" | "caution" | "success" {
  const upper = raw.toUpperCase();
  if (upper === "TIP" || upper === "ASTUCE") return "tip";
  if (upper === "IMPORTANT") return "important";
  if (upper === "WARNING" || upper === "ATTENTION") return "warning";
  if (upper === "CAUTION" || upper === "ALERTE") return "caution";
  if (upper === "SUCCESS" || upper === "SUCCES") return "success";
  return "note";
}

const DEFAULT_CALLOUT_TITLES: Record<
  "note" | "tip" | "important" | "warning" | "caution" | "success",
  string
> = {
  note: "Note",
  tip: "Astuce",
  important: "Important",
  warning: "Attention",
  caution: "Alerte",
  success: "Validé",
};

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function parseTableAlignments(line: string): Array<"left" | "center" | "right"> | null {
  const cells = splitTableCells(line);
  if (cells.length === 0) return null;
  const alignments: Array<"left" | "center" | "right"> = [];
  for (const cell of cells) {
    if (!/^:?-{2,}:?$/.test(cell)) return null;
    if (cell.startsWith(":") && cell.endsWith(":")) alignments.push("center");
    else if (cell.endsWith(":")) alignments.push("right");
    else alignments.push("left");
  }
  return alignments;
}

function isListLine(line: string): boolean {
  return /^\s*(?:[-*•]|\d+\.)\s+/.test(line);
}

export function parseMarkdownBlocks(raw: string): BlockNode[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Bloc de code ```lang
    const fenceMatch = /^```([a-zA-Z0-9_+-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? "";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", lang, content: codeLines.join("\n") });
      continue;
    }

    // 2. Séparateur horizontal --- ou ***
    if (/^(?:---+|===+|\*\*\*+)$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // 3. Titre #..####
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(4, Math.max(1, headingMatch[1]?.length ?? 2)) as 1 | 2 | 3 | 4;
      blocks.push({ type: "heading", level, content: headingMatch[2] ?? "" });
      i += 1;
      continue;
    }

    // 4. Tableau Markdown
    if (trimmed.includes("|") && i + 1 < lines.length) {
      const alignments = parseTableAlignments(lines[i + 1] ?? "");
      if (alignments) {
        const headers = splitTableCells(trimmed);
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length) {
          const rowLine = (lines[i] ?? "").trim();
          if (!rowLine || !rowLine.includes("|")) break;
          rows.push(splitTableCells(rowLine));
          i += 1;
        }
        blocks.push({ type: "table", headers, alignments, rows });
        continue;
      }
    }

    // 5. Citation / Encart coloré > [!TIP]
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      const firstLine = quoteLines[0] ?? "";
      const calloutMatch = CALLOUT_HEADER_RE.exec(firstLine);
      if (calloutMatch) {
        const variant = normalizeCalloutVariant(calloutMatch[1] ?? "NOTE");
        const customTitle = (calloutMatch[2] ?? "").trim();
        const bodyLines = quoteLines.slice(1).filter((l, idx, arr) => {
          if (idx === 0 && !l.trim() && arr.length > 1) return false;
          return true;
        });
        blocks.push({
          type: "callout",
          variant,
          title: customTitle || DEFAULT_CALLOUT_TITLES[variant],
          lines: bodyLines,
        });
      } else {
        blocks.push({ type: "blockquote", lines: quoteLines });
      }
      continue;
    }

    // 6. Liste ordonnée ou à puces (avec tâches)
    if (isListLine(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: Array<{ text: string; checked?: boolean }> = [];
      while (i < lines.length) {
        const current = lines[i] ?? "";
        const currentTrimmed = current.trim();
        if (!currentTrimmed) break;
        const matchItem = ordered
          ? /^\s*\d+\.\s+(.+)$/.exec(current)
          : /^\s*[-*•]\s+(.+)$/.exec(current);
        if (!matchItem) break;
        const itemBody = matchItem[1] ?? "";
        const taskMatch = /^\[( |x|X)\]\s+(.+)$/.exec(itemBody);
        if (taskMatch) {
          items.push({
            text: taskMatch[2] ?? "",
            checked: (taskMatch[1] ?? "").toLowerCase() === "x",
          });
        } else {
          items.push({ text: itemBody });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // 7. Paragraphe
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      const currentTrimmed = current.trim();
      if (
        !currentTrimmed ||
        currentTrimmed.startsWith("```") ||
        currentTrimmed.startsWith(">") ||
        /^(#{1,4})\s+/.test(currentTrimmed) ||
        /^(?:---+|===+|\*\*\*+)$/.test(currentTrimmed) ||
        isListLine(current) ||
        (currentTrimmed.includes("|") &&
          i + 1 < lines.length &&
          parseTableAlignments(lines[i + 1] ?? "") !== null)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paraLines });
    } else {
      i += 1;
    }
  }

  return blocks;
}

/* ---------------------------------------------------------------- Sous-composants */

const CodeBlock = memo(function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(content).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      });
    }
  }, [content]);

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#0a0a0e]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5">
        <span className="font-mono text-[11px] font-medium text-muted-foreground lowercase">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copier le code"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">Copié</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-[1.6] text-foreground/90">
        <code>{content}</code>
      </pre>
    </div>
  );
});

const CALLOUT_STYLES: Record<
  "note" | "tip" | "important" | "warning" | "caution" | "success",
  { box: string; title: string; Icon: typeof Info }
> = {
  note: {
    box: "border-sky-400/25 bg-sky-500/[0.07]",
    title: "text-sky-300",
    Icon: Info,
  },
  tip: {
    box: "border-emerald-400/25 bg-emerald-500/[0.07]",
    title: "text-emerald-300",
    Icon: Lightbulb,
  },
  important: {
    box: "border-violet-400/25 bg-violet-500/[0.08]",
    title: "text-violet-300",
    Icon: Sparkles,
  },
  warning: {
    box: "border-amber-400/25 bg-amber-500/[0.07]",
    title: "text-amber-300",
    Icon: AlertTriangle,
  },
  caution: {
    box: "border-rose-400/25 bg-rose-500/[0.07]",
    title: "text-rose-300",
    Icon: ShieldAlert,
  },
  success: {
    box: "border-emerald-400/25 bg-emerald-500/[0.07]",
    title: "text-emerald-300",
    Icon: Check,
  },
};

/* ---------------------------------------------------------------- Composant principal */

export const AiRichMarkdown = memo(function AiRichMarkdown({
  text,
  className,
  onRenderAnimeLink,
  onRenderInternalLink,
}: AiRichMarkdownProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);

  const inlineOpts = (keyPrefix: string): RenderInlineOptions => ({
    keyPrefix,
    ...(onRenderAnimeLink ? { onRenderAnimeLink } : {}),
    ...(onRenderInternalLink ? { onRenderInternalLink } : {}),
  });

  return (
    <div className={cn("space-y-3.5 text-[15px] leading-[1.72] text-foreground/88", className)}>
      {blocks.map((block, blockIndex) => {
        if (block.type === "hr") {
          return <hr key={blockIndex} className="my-4 border-t border-white/[0.09]" />;
        }

        if (block.type === "code") {
          return <CodeBlock key={blockIndex} lang={block.lang} content={block.content} />;
        }

        if (block.type === "heading") {
          const inline = renderMarkdownInline(block.content, inlineOpts(`h-${blockIndex}`));
          if (block.level === 1) {
            return (
              <h2
                key={blockIndex}
                className="font-serif text-xl font-semibold tracking-tight text-foreground pt-1"
              >
                {inline}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3
                key={blockIndex}
                className="text-[17px] font-semibold tracking-tight text-foreground pt-1"
              >
                {inline}
              </h3>
            );
          }
          return (
            <h4
              key={blockIndex}
              className="text-[15.5px] font-semibold tracking-tight text-foreground/95"
            >
              {inline}
            </h4>
          );
        }

        if (block.type === "table") {
          return (
            <div
              key={blockIndex}
              className="overflow-x-auto rounded-xl border border-white/[0.1] bg-[#0c0c11]"
            >
              <table className="w-full border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-white/[0.1] bg-white/[0.035]">
                    {block.headers.map((header, colIdx) => {
                      const align = block.alignments[colIdx] ?? "left";
                      return (
                        <th
                          key={colIdx}
                          className={cn(
                            "px-3.5 py-2.5 text-xs font-semibold tracking-wide text-foreground/90",
                            align === "center" && "text-center",
                            align === "right" && "text-right",
                          )}
                        >
                          {renderMarkdownInline(header, inlineOpts(`th-${blockIndex}-${colIdx}`))}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {block.rows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="transition-colors hover:bg-white/[0.025]">
                      {block.headers.map((_, colIdx) => {
                        const align = block.alignments[colIdx] ?? "left";
                        const cell = row[colIdx] ?? "";
                        return (
                          <td
                            key={colIdx}
                            className={cn(
                              "px-3.5 py-2.5 text-foreground/85 tabular-nums",
                              align === "center" && "text-center",
                              align === "right" && "text-right",
                            )}
                          >
                            {renderMarkdownInline(
                              cell,
                              inlineOpts(`td-${blockIndex}-${rowIdx}-${colIdx}`),
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "callout") {
          const style = CALLOUT_STYLES[block.variant];
          const Icon = style.Icon;
          return (
            <div
              key={blockIndex}
              className={cn("rounded-xl border px-4 py-3 text-[14px] leading-relaxed", style.box)}
            >
              <div className={cn("flex items-center gap-2 text-xs font-semibold", style.title)}>
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{block.title}</span>
              </div>
              {block.lines.length > 0 ? (
                <div className="mt-1.5 space-y-1 text-foreground/88">
                  {block.lines.map((line, lIdx) => (
                    <p key={lIdx}>
                      {renderMarkdownInline(line, inlineOpts(`co-${blockIndex}-${lIdx}`))}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          );
        }

        if (block.type === "blockquote") {
          return (
            <blockquote
              key={blockIndex}
              className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-3 text-[14.5px] italic text-foreground/80"
            >
              {block.lines.map((line, lIdx) => (
                <p key={lIdx}>
                  {renderMarkdownInline(line, inlineOpts(`bq-${blockIndex}-${lIdx}`))}
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === "list") {
          if (block.ordered) {
            return (
              <ol key={blockIndex} className="space-y-2 pl-1">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="flex gap-3">
                    <span className="mt-0.5 min-w-[1.25rem] font-mono text-xs font-semibold text-primary tabular-nums">
                      {itemIdx + 1}.
                    </span>
                    <span className="min-w-0 flex-1">
                      {renderMarkdownInline(item.text, inlineOpts(`ol-${blockIndex}-${itemIdx}`))}
                    </span>
                  </li>
                ))}
              </ol>
            );
          }

          return (
            <ul key={blockIndex} className="space-y-2">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-3">
                  {typeof item.checked === "boolean" ? (
                    <span
                      aria-label={item.checked ? "Coché" : "À faire"}
                      className={cn(
                        "mt-1 grid h-4 w-4 shrink-0 place-items-center rounded border",
                        item.checked
                          ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                          : "border-white/25 bg-white/[0.03]",
                      )}
                    >
                      {item.checked ? <Check className="h-3 w-3" /> : null}
                    </span>
                  ) : (
                    <span className="mt-[11px] h-[3px] w-2 shrink-0 bg-primary/80" />
                  )}
                  <span
                    className={cn(
                      "min-w-0 flex-1",
                      item.checked && "text-muted-foreground line-through",
                    )}
                  >
                    {renderMarkdownInline(item.text, inlineOpts(`ul-${blockIndex}-${itemIdx}`))}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIndex} className="whitespace-pre-wrap">
            {renderMarkdownInline(block.lines.join("\n"), inlineOpts(`p-${blockIndex}`))}
          </p>
        );
      })}
    </div>
  );
});
