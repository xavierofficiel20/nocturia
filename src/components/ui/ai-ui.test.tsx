import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AiThinkingCard } from "./ai-thinking-card";
import type { AiToolStep } from "./ai-tool-steps";
import { ChatReasoning } from "./chat-reasoning";
import { PromptComposer } from "./prompt-composer";

describe("Nouvelle interface IA (ChatReasoning, AiThinkingCard, PromptComposer)", () => {
  it("ouvre ChatReasoning pendant la recherche puis le replie automatiquement à la fin", () => {
    const runningSteps: AiToolStep[] = [
      {
        key: "analyze",
        name: "analyze",
        label: "Analyse de votre demande",
        status: "done",
        summary: "1 recherche prévue",
      },
      {
        key: "call_1",
        name: "search_catalogue",
        label: "Recherche dans le catalogue",
        status: "running",
        summary: "",
      },
    ];

    const { rerender } = render(<ChatReasoning partsInAccordion={runningSteps} isRunning />);
    expect(screen.getByText("Réflexion en cours…")).toBeTruthy();
    expect(screen.getByText("Recherche dans le catalogue")).toBeTruthy();

    const finishedSteps: AiToolStep[] = [
      runningSteps[0]!,
      {
        key: "call_1",
        name: "search_catalogue",
        label: "Recherche dans le catalogue",
        status: "done",
        summary: "4 animés trouvés",
      },
    ];

    rerender(<ChatReasoning partsInAccordion={finishedSteps} isRunning={false} />);
    const trigger = screen.getByRole("button", { name: /Réflexion terminée · 1 outil utilisé/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/4 animés trouvés/)).toBeTruthy();
  });

  it("affiche AiThinkingCard avec le bouton d'arrêt fonctionnel", () => {
    const onStop = vi.fn();
    render(
      <AiThinkingCard
        activeStep={{
          key: "call_2",
          name: "search_anime_themes",
          label: "Recherche des musiques",
          status: "waiting",
          summary: "Pause de 2,0 s",
        }}
        onStop={onStop}
      />,
    );

    expect(screen.getByText("pause 2 s")).toBeTruthy();
    expect(screen.getByText("Pause de 2,0 s")).toBeTruthy();
    const stopButton = screen.getByRole("button", { name: "Arrêter la recherche" });
    fireEvent.click(stopButton);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("prend en charge defaultValue='reasoning' sur ChatReasoning", () => {
    const steps: AiToolStep[] = [
      {
        key: "analyze",
        name: "analyze",
        label: "Analyse de votre demande",
        status: "done",
        summary: "Comparaison prête",
      },
    ];
    render(<ChatReasoning partsInAccordion={steps} defaultValue="reasoning" />);
    const trigger = screen.getByRole("button", { name: /Réflexion terminée/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("gère les modes, le menu modèle, l'ajout d'URL d'image et l'envoi dans PromptComposer", () => {
    const onChange = vi.fn();
    const onModeChange = vi.fn();
    const onPresetChange = vi.fn();
    const onAttachmentChange = vi.fn();
    const onSubmit = vi.fn();
    const onStop = vi.fn();

    render(
      <PromptComposer
        value="Compare Frieren et Vinland Saga"
        onChange={onChange}
        mode="conseil"
        onModeChange={onModeChange}
        presetId="equilibre"
        onPresetChange={onPresetChange}
        attachment={null}
        onAttachmentChange={onAttachmentChange}
        onSubmit={onSubmit}
        onStop={onStop}
        busy={false}
        cooldownRemainingMs={0}
        cooldownTotalMs={8000}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Outils & Web" }));
    expect(onModeChange).toHaveBeenCalledWith("general");

    fireEvent.click(screen.getByRole("radio", { name: "Comparateur" }));
    expect(onModeChange).toHaveBeenCalledWith("comparateur");

    fireEvent.click(screen.getByRole("button", { name: /Équilibré/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Approfondi/i }));
    expect(onPresetChange).toHaveBeenCalledWith("approfondi");

    fireEvent.click(screen.getByRole("button", { name: "Joindre une capture ou un lien d'image" }));
    const urlInput = screen.getByLabelText("URL d'image publique");
    fireEvent.change(urlInput, { target: { value: "https://example.com/frame.png" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onAttachmentChange).toHaveBeenCalledWith({
      kind: "url",
      label: "example.com",
      url: "https://example.com/frame.png",
    });

    fireEvent.click(screen.getByRole("button", { name: "Envoyer le message" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
