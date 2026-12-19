/* ============================================================================
  Parseur Markdown sécurisé pour les descriptions de profil Nocturia
  - 100 % AST pur (aucun innerHTML, zéro risque XSS)
  - Gère : gras, italique, souligné, barré, code inline, liens https://,
    titres (# / ## / ###), citations (>), listes (- / *), séparateurs (---),
    et retours à la ligne façon Discord.
============================================================================ */

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "break" }
  | { type: "bold"; children: InlineToken[] }
  | { type: "italic"; children: InlineToken[] }
  | { type: "underline"; children: InlineToken[] }
  | { type: "strike"; children: InlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; inlines: InlineToken[] }
  | { type: "quote"; inlines: InlineToken[] }
  | { type: "list"; items: InlineToken[][] }
  | { type: "rule" }
  | { type: "paragraph"; inlines: InlineToken[] };

export type MarkdownSnippetKind =
  "bold" | "italic" | "underline" | "strike" | "code" | "link" | "list";

/** Valide strictement les URLs autorisées dans les liens Markdown (http/https uniquement). */
export function sanitizeMarkdownHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Parse une chaîne inline en tokens sécurisés (profondeur bornée). */
export function parseInlineMarkdown(input: string, depth = 0): InlineToken[] {
  if (!input) return [];
  if (depth > 4) return [{ type: "text", value: input }];

  const tokens: InlineToken[] = [];
  let i = 0;
  let textBuffer = "";

  const flushText = () => {
    if (textBuffer) {
      tokens.push({ type: "text", value: textBuffer });
      textBuffer = "";
    }
  };

  while (i < input.length) {
    const rest = input.slice(i);

    // Code inline : `...`
    if (rest.startsWith("`")) {
      const end = input.indexOf("`", i + 1);
      if (end > i + 1) {
        flushText();
        tokens.push({ type: "code", value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Lien Markdown : [label](https://...)
    if (rest.startsWith("[")) {
      const linkMatch = /^\[([^\]\n]{1,120})\]\(([^)\s\n]{1,500})\)/.exec(rest);
      if (linkMatch) {
        const label = linkMatch[1] ?? "";
        const rawHref = linkMatch[2] ?? "";
        const safeHref = sanitizeMarkdownHref(rawHref);
        if (safeHref) {
          flushText();
          tokens.push({ type: "link", label, href: safeHref });
          i += linkMatch[0].length;
          continue;
        }
      }
    }

    // Gras : **...**
    if (rest.startsWith("**")) {
      const end = input.indexOf("**", i + 2);
      if (end > i + 2) {
        flushText();
        tokens.push({
          type: "bold",
          children: parseInlineMarkdown(input.slice(i + 2, end), depth + 1),
        });
        i = end + 2;
        continue;
      }
    }

    // Souligné : __...__
    if (rest.startsWith("__")) {
      const end = input.indexOf("__", i + 2);
      if (end > i + 2) {
        flushText();
        tokens.push({
          type: "underline",
          children: parseInlineMarkdown(input.slice(i + 2, end), depth + 1),
        });
        i = end + 2;
        continue;
      }
    }

    // Barré : ~~...~~
    if (rest.startsWith("~~")) {
      const end = input.indexOf("~~", i + 2);
      if (end > i + 2) {
        flushText();
        tokens.push({
          type: "strike",
          children: parseInlineMarkdown(input.slice(i + 2, end), depth + 1),
        });
        i = end + 2;
        continue;
      }
    }

    // Italique : *...* (sans capturer **)
    if (rest.startsWith("*") && !rest.startsWith("**")) {
      const end = input.indexOf("*", i + 1);
      if (end > i + 1) {
        flushText();
        tokens.push({
          type: "italic",
          children: parseInlineMarkdown(input.slice(i + 1, end), depth + 1),
        });
        i = end + 1;
        continue;
      }
    }

    // Italique : _..._ (uniquement en limite de mot pour préserver les pseudos comme xavier_officiel2)
    if (rest.startsWith("_") && !rest.startsWith("__")) {
      const prevChar = i > 0 ? input[i - 1] : " ";
      const isBoundaryStart = !prevChar || /[\s([{-]/.test(prevChar);
      if (isBoundaryStart) {
        const end = input.indexOf("_", i + 1);
        const nextChar = end !== -1 ? input[end + 1] : undefined;
        const isBoundaryEnd = !nextChar || /[\s.,!?;:)\]}—-]/.test(nextChar);
        if (end > i + 1 && isBoundaryEnd) {
          flushText();
          tokens.push({
            type: "italic",
            children: parseInlineMarkdown(input.slice(i + 1, end), depth + 1),
          });
          i = end + 1;
          continue;
        }
      }
    }

    textBuffer += input[i] ?? "";
    i += 1;
  }

  flushText();
  return tokens;
}

function joinLinesWithBreaks(lines: string[]): InlineToken[] {
  const out: InlineToken[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push({ type: "break" });
    out.push(...parseInlineMarkdown(line));
  });
  return out;
}

/** Parse une description de profil complète en blocs Markdown structurés. */
export function parseProfileMarkdown(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    // Ligne vide
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Séparateur horizontal : ---, ***, ___
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "rule" });
      i += 1;
      continue;
    }

    // Titre : #, ##, ###
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1]!.length) as 1 | 2 | 3;
      blocks.push({
        type: "heading",
        level,
        inlines: parseInlineMarkdown(headingMatch[2]!.trim()),
      });
      i += 1;
      continue;
    }

    // Citation : > ...
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? "").trim())) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "quote",
        inlines: joinLinesWithBreaks(quoteLines),
      });
      continue;
    }

    // Liste à puces : - item ou * item
    if (/^[-*]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? "").trim())) {
        const content = (lines[i] ?? "").trim().replace(/^[-*]\s+/, "");
        items.push(parseInlineMarkdown(content));
        i += 1;
      }
      blocks.push({ type: "list", items });
      continue;
    }

    // Paragraphe (regroupe les lignes consécutives jusqu'à une ligne vide ou un bloc spécial)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? "").trim();
      if (
        !current ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(current) ||
        /^(#{1,3})\s+/.test(current) ||
        /^>\s?/.test(current) ||
        /^[-*]\s+/.test(current)
      ) {
        break;
      }
      paraLines.push(lines[i] ?? "");
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({
        type: "paragraph",
        inlines: joinLinesWithBreaks(paraLines),
      });
    }
  }

  return blocks;
}

/** Insère un raccourci Markdown autour de la sélection dans le champ bio. */
export function insertMarkdownSnippet(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  kind: MarkdownSnippetKind,
): { nextValue: string; nextCursorStart: number; nextCursorEnd: number } {
  const start = Math.max(0, Math.min(value.length, selectionStart));
  const end = Math.max(start, Math.min(value.length, selectionEnd));
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);

  const wrap = (prefix: string, suffix: string, placeholder: string) => {
    const inner = selected || placeholder;
    const nextValue = `${before}${prefix}${inner}${suffix}${after}`;
    return {
      nextValue,
      nextCursorStart: start + prefix.length,
      nextCursorEnd: start + prefix.length + inner.length,
    };
  };

  switch (kind) {
    case "bold":
      return wrap("**", "**", "texte en gras");
    case "italic":
      return wrap("*", "*", "italique");
    case "underline":
      return wrap("__", "__", "souligné");
    case "strike":
      return wrap("~~", "~~", "barré");
    case "code":
      return wrap("`", "`", "code");
    case "link": {
      const label = selected || "Nocturia";
      const inserted = `[${label}](https://nocturia.app)`;
      return {
        nextValue: `${before}${inserted}${after}`,
        nextCursorStart: start + label.length + 3,
        nextCursorEnd: start + inserted.length - 1,
      };
    }
    case "list": {
      const prefix = before.length > 0 && !before.endsWith("\n") ? "\n- " : "- ";
      const inner = selected || "Élément";
      const nextValue = `${before}${prefix}${inner}${after}`;
      return {
        nextValue,
        nextCursorStart: start + prefix.length,
        nextCursorEnd: start + prefix.length + inner.length,
      };
    }
  }
}
