import test from "node:test";
import assert from "node:assert/strict";
import {
  insertMarkdownSnippet,
  parseInlineMarkdown,
  parseProfileMarkdown,
  sanitizeMarkdownHref,
} from "./profile-markdown";

test("sanitizeMarkdownHref accepts https/http and blocks unsafe protocols", () => {
  assert.equal(sanitizeMarkdownHref("https://nocturia.app/profil"), "https://nocturia.app/profil");
  assert.equal(sanitizeMarkdownHref("http://example.com"), "http://example.com/");
  assert.equal(sanitizeMarkdownHref("javascript:alert(1)"), null);
  assert.equal(sanitizeMarkdownHref("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeMarkdownHref("not-a-url"), null);
});

test("parseInlineMarkdown handles bold, italic, underline, strike, code, and safe links", () => {
  const tokens = parseInlineMarkdown(
    "Founder of **Nocturia**, *anime*, __v1.4__, ~~old~~, `VOSTFR` & [Site](https://nocturia.app)",
  );
  assert.ok(tokens.some((t) => t.type === "bold"));
  assert.ok(tokens.some((t) => t.type === "italic"));
  assert.ok(tokens.some((t) => t.type === "underline"));
  assert.ok(tokens.some((t) => t.type === "strike"));
  assert.ok(tokens.some((t) => t.type === "code" && t.value === "VOSTFR"));
  assert.ok(
    tokens.some(
      (t) => t.type === "link" && t.label === "Site" && t.href === "https://nocturia.app/",
    ),
  );
});

test("parseInlineMarkdown preserves underscores inside usernames and rejects javascript links", () => {
  const usernameTokens = parseInlineMarkdown("Contact xavier_officiel2_dev ici");
  assert.deepEqual(usernameTokens, [{ type: "text", value: "Contact xavier_officiel2_dev ici" }]);

  const unsafeTokens = parseInlineMarkdown("[Clique](javascript:alert(1))");
  assert.equal(
    unsafeTokens.some((t) => t.type === "link"),
    false,
  );
});

test("parseProfileMarkdown parses headings, quotes, lists, rules, and soft breaks", () => {
  const md = [
    "# Nocturia",
    "Founder & Dev of **Nocturia**",
    "Animé · Streaming",
    "",
    "---",
    "> Citation du soir",
    "- Frieren",
    "- Solo Leveling",
  ].join("\n");

  const blocks = parseProfileMarkdown(md);
  assert.equal(blocks.length, 5);
  assert.equal(blocks[0]?.type, "heading");
  assert.equal(blocks[1]?.type, "paragraph");
  if (blocks[1]?.type === "paragraph") {
    assert.ok(blocks[1].inlines.some((t) => t.type === "break"));
  }
  assert.equal(blocks[2]?.type, "rule");
  assert.equal(blocks[3]?.type, "quote");
  assert.equal(blocks[4]?.type, "list");
  if (blocks[4]?.type === "list") {
    assert.equal(blocks[4].items.length, 2);
  }
});

test("insertMarkdownSnippet wraps selected text and inserts placeholders cleanly", () => {
  const bold = insertMarkdownSnippet("Hello Nocturia!", 6, 14, "bold");
  assert.equal(bold.nextValue, "Hello **Nocturia**!");
  assert.equal(bold.nextCursorStart, 8);
  assert.equal(bold.nextCursorEnd, 16);

  const link = insertMarkdownSnippet("", 0, 0, "link");
  assert.equal(link.nextValue, "[Nocturia](https://nocturia.app)");

  const list = insertMarkdownSnippet("Ligne 1", 7, 7, "list");
  assert.equal(list.nextValue, "Ligne 1\n- Élément");
});
