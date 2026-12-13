import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AiRichMarkdown } from "./ai-rich-markdown";

describe("AiRichMarkdown — Markdown riche, couleurs et sécurité", () => {
  it("rend les titres, tableaux alignés, listes de tâches, callouts, surlignage et liens anime", () => {
    const markdown = [
      "# Bilan de la semaine",
      "",
      "Voici ==l'essentiel== avec [anime:42] et ~~l'ancien plan~~.",
      "",
      "> [!TIP] Conseil rapide",
      "> Regarde **Frieren** en premier.",
      "",
      "| Titre | Score | Note |",
      "| :--- | :---: | ---: |",
      "| Frieren | 9.3 | {color:vert}Chef-d'oeuvre{/color} |",
      "| Solo Leveling | 8.5 | {badge:jaune}Action{/badge} |",
      "",
      "- [x] Vérifier le planning",
      "- [ ] Lancer l'épisode",
    ].join("\n");

    render(<AiRichMarkdown text={markdown} />);

    expect(screen.getByRole("heading", { name: "Bilan de la semaine" })).toBeTruthy();
    expect(screen.getByText("l'essentiel").tagName).toBe("MARK");
    expect(screen.getByText("l'ancien plan").tagName).toBe("DEL");
    expect(screen.getByText("Conseil rapide")).toBeTruthy();
    expect(screen.getByText("Chef-d'oeuvre").className).toContain("text-emerald-400");
    expect(screen.getByText("Action").className).toContain("bg-amber-500/12");
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByLabelText("Coché")).toBeTruthy();
    expect(screen.getByLabelText("À faire")).toBeTruthy();
    const animeLink = screen.getByRole("link", { name: /Voir la fiche/i });
    expect(animeLink.getAttribute("href")).toBe("/anime/42");
  });

  it("prend en charge ::couleur[texte], hex validé et les balises colorées sûres", () => {
    const text = [
      "Statut : ::bleu[En ligne] et {c:#38bdf8}Ciel{/c}.",
      `Alerte <span style="color: rouge">critique</span> ou <font color="orange">modérée</font>.`,
    ].join(" ");

    render(<AiRichMarkdown text={text} />);

    expect(screen.getByText("En ligne").className).toContain("text-sky-400");
    expect(screen.getByText("Ciel").getAttribute("style")).toContain("color");
    expect(screen.getByText("critique").className).toContain("text-rose-400");
    expect(screen.getByText("modérée").className).toContain("text-orange-400");
  });

  it("copie le contenu d'un bloc de code via le bouton Copier", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const snippet = "```ts\nconst ok = true;\n```";
    render(<AiRichMarkdown text={snippet} />);

    expect(screen.getByText("ts")).toBeTruthy();
    expect(screen.getByText("const ok = true;")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copier le code" }));
    expect(writeText).toHaveBeenCalledWith("const ok = true;");
    expect(await screen.findByText("Copié")).toBeTruthy();
  });

  it("neutralise les liens javascript: et n'injecte jamais de balise script", () => {
    const malicious =
      "Clique [piège](javascript:alert(1)) et <script>window.__hack=1</script> ou [wiki](https://fr.wikipedia.org/wiki/Markdown_(langage)).";
    const { container } = render(<AiRichMarkdown text={malicious} />);

    expect(container.querySelector("script")).toBeNull();
    expect(screen.queryByRole("link", { name: "piège" })).toBeNull();
    expect(screen.getByText(/piège/)).toBeTruthy();

    const safeLink = screen.getByRole("link", { name: /wiki/i });
    expect(safeLink.getAttribute("href")).toBe("https://fr.wikipedia.org/wiki/Markdown_(langage)");
    expect(safeLink.getAttribute("rel")).toContain("noopener");
  });

  it("rend les dégradés sûrs {gradient:...} (presets et bicouleurs)", () => {
    const text =
      "Bienvenue sur {gradient:gemini}Nocturia{/gradient} avec {gradient:bleu-violet}un style net{/gradient} et {gradient:#38bdf8-#f472b6}du rose ciel{/gradient}.";
    render(<AiRichMarkdown text={text} />);

    const geminiSpan = screen.getByText("Nocturia");
    expect(geminiSpan.className).toContain("text-transparent");
    expect(geminiSpan.getAttribute("style")).toContain("linear-gradient");

    const duoSpan = screen.getByText("un style net");
    expect(duoSpan.getAttribute("style")).toContain("#38bdf8");
    expect(duoSpan.getAttribute("style")).toContain("#c084fc");

    const hexSpan = screen.getByText("du rose ciel");
    expect(hexSpan.getAttribute("style")).toContain("#38bdf8");
    expect(hexSpan.getAttribute("style")).toContain("#f472b6");
  });
});
