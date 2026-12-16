import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmbientMusic } from "./AmbientMusic";

describe("AmbientMusic", () => {
  let instances: Array<{
    src: string;
    loop: boolean;
    preload: string;
    volume: number;
    paused: boolean;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
  }>;

  beforeEach(() => {
    instances = [];
    window.localStorage.clear();
    class MockAudio {
      src: string;
      loop = false;
      preload = "";
      volume = 1;
      paused = true;
      play = vi.fn().mockImplementation(async () => {
        this.paused = false;
      });
      pause = vi.fn().mockImplementation(() => {
        this.paused = true;
      });

      constructor(src: string) {
        this.src = src;
        instances.push(this);
      }
    }
    vi.stubGlobal("Audio", MockAudio);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const unlock = async () => {
    fireEvent.pointerDown(window);
    await act(async () => {});
  };

  it("attend un geste utilisateur puis joue en boucle, et se coupe sur les fiches d'animé", async () => {
    const { rerender } = render(<AmbientMusic pathname="/" />);
    await act(async () => {});

    expect(instances).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: /Lancer la musique d'ambiance/i }),
    ).toBeInTheDocument();

    await unlock();

    expect(instances).toHaveLength(1);
    const audio = instances[0]!;
    expect(audio.src).toContain("/assets/aistudio/atlasaudio-calm-621544_bb0fbb1a.mp3");
    expect(audio.loop).toBe(true);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /Couper la musique d'ambiance/i }),
    ).toBeInTheDocument();

    rerender(<AmbientMusic pathname="/anime/16498" />);
    await act(async () => {});

    expect(screen.queryByRole("button", { name: /musique d'ambiance/i })).toBeNull();
  });

  it("ne lance pas la musique si la page initiale est une fiche d'animé", async () => {
    render(<AmbientMusic pathname="/anime/21" />);
    await act(async () => {});
    await unlock();

    expect(instances).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /musique d'ambiance/i })).toBeNull();
  });

  it("permet de couper et réactiver la musique d'ambiance", async () => {
    render(<AmbientMusic pathname="/catalogue" />);
    await act(async () => {});
    await unlock();

    fireEvent.click(screen.getByRole("button", { name: /Couper la musique d'ambiance/i }));

    expect(window.localStorage.getItem("nocturia:ambient-music-muted")).toBe("true");
    expect(screen.getByRole("button", { name: /Activer la musique d'ambiance/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Activer la musique d'ambiance/i }));
    await act(async () => {});
    expect(window.localStorage.getItem("nocturia:ambient-music-muted")).toBe("false");
  });

  it("respecte l'état muet enregistré sans lancer la lecture au chargement", async () => {
    window.localStorage.setItem("nocturia:ambient-music-muted", "true");
    render(<AmbientMusic pathname="/" />);
    await act(async () => {});
    await unlock();

    expect(instances.every((i) => i.play.mock.calls.length === 0)).toBe(true);
    expect(screen.getByRole("button", { name: /Activer la musique d'ambiance/i })).toBeTruthy();
  });
});
