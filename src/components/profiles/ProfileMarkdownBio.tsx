import { Fragment, useMemo } from "react";
import { parseProfileMarkdown, type InlineToken } from "@/lib/profile-markdown";
import { cn } from "@/lib/utils";

interface ProfileMarkdownBioProps {
  content: string;
  isLightTheme?: boolean;
  className?: string;
}

function renderInlineTokens(tokens: InlineToken[], isLightTheme: boolean, keyPrefix: string) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.value}</Fragment>;
      case "break":
        return <br key={key} />;
      case "bold":
        return (
          <strong
            key={key}
            className={cn("font-semibold", isLightTheme ? "text-foreground" : "text-white")}
          >
            {renderInlineTokens(token.children, isLightTheme, key)}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineTokens(token.children, isLightTheme, key)}
          </em>
        );
      case "underline":
        return (
          <span key={key} className="underline underline-offset-2">
            {renderInlineTokens(token.children, isLightTheme, key)}
          </span>
        );
      case "strike":
        return (
          <del key={key} className="line-through opacity-75">
            {renderInlineTokens(token.children, isLightTheme, key)}
          </del>
        );
      case "code":
        return (
          <code
            key={key}
            className={cn(
              "rounded-md px-1.5 py-0.5 font-mono text-[12px]",
              isLightTheme
                ? "bg-black/[0.06] text-foreground"
                : "border border-white/10 bg-black/35 text-violet-200",
            )}
          >
            {token.value}
          </code>
        );
      case "link":
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "font-medium underline decoration-current/45 underline-offset-2 transition-colors",
              isLightTheme
                ? "text-violet-700 hover:text-violet-900"
                : "text-violet-300 hover:text-violet-200",
            )}
          >
            {token.label}
          </a>
        );
    }
  });
}

export function ProfileMarkdownBio({
  content,
  isLightTheme = false,
  className,
}: ProfileMarkdownBioProps) {
  const blocks = useMemo(() => parseProfileMarkdown(content), [content]);

  if (blocks.length === 0) return null;

  return (
    <div
      className={cn(
        "space-y-2 break-words text-[13.5px] leading-[1.55]",
        isLightTheme ? "text-foreground/85" : "text-white/85",
        className,
      )}
    >
      {blocks.map((block, index) => {
        const key = `md-b-${index}`;
        switch (block.type) {
          case "heading": {
            const headingClasses =
              block.level === 1
                ? "text-base font-bold"
                : block.level === 2
                  ? "text-[14.5px] font-bold"
                  : "text-[13.5px] font-semibold";
            return (
              <p
                key={key}
                className={cn(
                  "font-display tracking-[-0.015em]",
                  headingClasses,
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                {renderInlineTokens(block.inlines, isLightTheme, key)}
              </p>
            );
          }
          case "rule":
            return (
              <hr
                key={key}
                className={cn(
                  "my-2 border-0 border-t",
                  isLightTheme ? "border-black/10" : "border-white/14",
                )}
              />
            );
          case "quote":
            return (
              <blockquote
                key={key}
                className={cn(
                  "border-l-2 pl-3 italic",
                  isLightTheme
                    ? "border-violet-500/60 text-foreground/75"
                    : "border-violet-400/65 text-white/75",
                )}
              >
                {renderInlineTokens(block.inlines, isLightTheme, key)}
              </blockquote>
            );
          case "list":
            return (
              <ul key={key} className="space-y-1 pl-4">
                {block.items.map((item, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`} className="list-disc marker:text-violet-400/80">
                    {renderInlineTokens(item, isLightTheme, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ul>
            );
          case "paragraph":
            return <p key={key}>{renderInlineTokens(block.inlines, isLightTheme, key)}</p>;
        }
      })}
    </div>
  );
}
