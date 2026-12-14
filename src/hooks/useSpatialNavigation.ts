import { useEffect } from "react";
import { useTV } from "@/lib/tv-context";
import { findNextFocusable, keyToDirection, type SpatialCandidate } from "@/lib/tv-spatial";

const FOCUSABLE_SELECTOR = '[data-tv-focusable="true"]:not([disabled]):not([aria-disabled="true"])';

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

function getTrapRoot(activeFocusTrap: string | null): ParentNode {
  if (!activeFocusTrap) return document;
  const trapEl = document.querySelector<HTMLElement>(`[data-tv-trap="${activeFocusTrap}"]`);
  return trapEl ?? document;
}

function scrollElementComfortably(el: HTMLElement, instant: boolean) {
  try {
    el.scrollIntoView({
      behavior: instant ? "auto" : "smooth",
      block: "center",
      inline: "center",
    });
  } catch {
    el.scrollIntoView();
  }
}

/**
 * Global Spatial Navigation hook for 10-Foot Smart TV UI.
 * Handles D-Pad arrow keys, Enter/OK/Space, Escape/Backspace, M (Quick Menu),
 * focus traps, section focus memory, and smooth centered auto-scrolling.
 */
export function useSpatialNavigation() {
  const {
    isTVMode,
    settings,
    activeFocusTrap,
    sidebarExpanded,
    setSidebarExpanded,
    searchOpen,
    setSearchOpen,
    quickMenuOpen,
    setQuickMenuOpen,
    screensaverActive,
    setScreensaverActive,
    focusSidebar,
    rememberSectionFocus,
    getRememberedSectionFocus,
    playSound,
    touchActivity,
  } = useTV();

  // Track focus memory whenever any tv-focusable element gains focus
  useEffect(() => {
    if (!isTVMode) return;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const focusable = target.closest<HTMLElement>('[data-tv-focusable="true"]');
      if (!focusable) return;

      const sectionEl = focusable.closest<HTMLElement>("[data-tv-section]");
      const sectionId = sectionEl?.dataset["tvSection"];
      const itemId = focusable.dataset["tvId"];
      if (sectionId && itemId) {
        rememberSectionFocus(sectionId, itemId);
      }

      // Auto-expand sidebar when focus enters it, collapse when focus moves into main content
      const insideSidebar = Boolean(focusable.closest('[data-tv-zone="sidebar"]'));
      if (insideSidebar) {
        setSidebarExpanded(true);
      } else if (!activeFocusTrap) {
        setSidebarExpanded(false);
      }
    };

    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [activeFocusTrap, isTVMode, rememberSectionFocus, setSidebarExpanded]);

  // Global keyboard / remote control listener
  useEffect(() => {
    if (!isTVMode) return;

    const onKeyDown = (e: KeyboardEvent) => {
      touchActivity();

      // Dismiss screensaver on any key
      if (screensaverActive) {
        e.preventDefault();
        setScreensaverActive(false);
        playSound("back");
        return;
      }

      const activeEl =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const isTextInput =
        activeEl !== null &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA") &&
        (activeEl as HTMLInputElement).type !== "button";

      // Quick Menu toggle via "M" key (when not typing in a text field)
      if (
        (e.key === "m" || e.key === "M") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTextInput
      ) {
        e.preventDefault();
        setQuickMenuOpen(!quickMenuOpen);
        playSound(quickMenuOpen ? "back" : "select");
        return;
      }

      // Media transport keys dispatch custom event consumed by TVVideoPlayer
      if (
        e.key === "MediaPlayPause" ||
        e.key === "MediaFastForward" ||
        e.key === "MediaRewind" ||
        e.key === "MediaTrackNext" ||
        e.key === "MediaTrackPrevious" ||
        e.key === "ChannelUp" ||
        e.key === "ChannelDown"
      ) {
        window.dispatchEvent(new CustomEvent("nocturia:tv-media-key", { detail: { key: e.key } }));
        return;
      }

      // Escape / Backspace navigation
      if (e.key === "Escape" || (e.key === "Backspace" && !isTextInput)) {
        // Give local overlays / player menus a chance to intercept first
        const backEvent = new CustomEvent("nocturia:tv-back", { cancelable: true });
        window.dispatchEvent(backEvent);
        if (backEvent.defaultPrevented) {
          e.preventDefault();
          playSound("back");
          return;
        }

        e.preventDefault();
        if (quickMenuOpen) {
          setQuickMenuOpen(false);
          playSound("back");
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          playSound("back");
          return;
        }

        const inSidebar = Boolean(activeEl?.closest('[data-tv-zone="sidebar"]'));
        if (!inSidebar && !activeFocusTrap) {
          playSound("back");
          focusSidebar();
          return;
        }
        if (inSidebar && sidebarExpanded) {
          setSidebarExpanded(false);
          const mainFirst = document.querySelector<HTMLElement>(
            `[data-tv-zone="main"] ${FOCUSABLE_SELECTOR}`,
          );
          if (mainFirst && isElementVisible(mainFirst)) {
            mainFirst.focus({ preventScroll: true });
            scrollElementComfortably(mainFirst, settings.performanceMode);
            playSound("back");
          }
        }
        return;
      }

      // OK / Enter / Space activation
      if ((e.key === "Enter" || (e.key === " " && !isTextInput)) && activeEl) {
        if (activeEl.dataset["tvFocusable"] === "true") {
          playSound("select");
          // Native button/link handles Enter/Space, but ensure Space also clicks links
          if (e.key === " " && activeEl.tagName === "A") {
            e.preventDefault();
            activeEl.click();
          }
        }
        return;
      }

      // Directional D-Pad spatial navigation
      const direction = keyToDirection(e.key);
      if (!direction) return;

      // Allow left/right cursor movement inside a focused text input unless at edges
      if (isTextInput && (direction === "left" || direction === "right")) {
        const input = activeEl as HTMLInputElement;
        const pos = input.selectionStart ?? 0;
        const len = input.value.length;
        if ((direction === "left" && pos > 0) || (direction === "right" && pos < len)) {
          return;
        }
      }

      e.preventDefault();

      const root = getTrapRoot(activeFocusTrap);
      const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        isElementVisible,
      );
      if (nodes.length === 0) return;

      const currentFocusable = activeEl?.closest<HTMLElement>('[data-tv-focusable="true"]') ?? null;

      // If nothing focused yet inside trap/page, focus first visible element
      if (!currentFocusable || !nodes.includes(currentFocusable)) {
        const first =
          nodes.find((n) => n.dataset["tvAutofocus"] === "true") ??
          nodes.find((n) => n.closest('[data-tv-zone="main"]')) ??
          nodes[0]!;
        first.focus({ preventScroll: true });
        scrollElementComfortably(first, settings.performanceMode);
        playSound("move");
        return;
      }

      const currentRect = currentFocusable.getBoundingClientRect();
      const currentSection =
        currentFocusable.closest<HTMLElement>("[data-tv-section]")?.dataset["tvSection"] ?? null;

      // Moving right out of sidebar returns to main content's remembered or first focusable
      if (
        direction === "right" &&
        !activeFocusTrap &&
        currentFocusable.closest('[data-tv-zone="sidebar"]')
      ) {
        const mainNodes = nodes.filter((n) => Boolean(n.closest('[data-tv-zone="main"]')));
        if (mainNodes.length > 0) {
          const preferred =
            mainNodes.find((n) => {
              const sec = n.closest<HTMLElement>("[data-tv-section]")?.dataset["tvSection"];
              return (
                sec && n.dataset["tvId"] && getRememberedSectionFocus(sec) === n.dataset["tvId"]
              );
            }) ?? mainNodes[0]!;
          setSidebarExpanded(false);
          preferred.focus({ preventScroll: true });
          scrollElementComfortably(preferred, settings.performanceMode);
          playSound("move");
          return;
        }
      }

      const candidates: SpatialCandidate<HTMLElement>[] = nodes
        .filter((n) => n !== currentFocusable)
        .map((n) => ({
          id: n,
          rect: n.getBoundingClientRect(),
          sectionId: n.closest<HTMLElement>("[data-tv-section]")?.dataset["tvSection"],
        }));

      let next = findNextFocusable(currentRect, candidates, direction, currentSection);

      // If moving left at the left edge of main content, smoothly jump into Sidebar!
      if (
        !next &&
        direction === "left" &&
        !activeFocusTrap &&
        currentFocusable.closest('[data-tv-zone="main"]')
      ) {
        playSound("move");
        focusSidebar();
        return;
      }

      // If jumping vertically into a different section, restore that section's last remembered element if visible
      if (next && (direction === "up" || direction === "down")) {
        const targetSection =
          next.closest<HTMLElement>("[data-tv-section]")?.dataset["tvSection"] ?? null;
        if (targetSection && targetSection !== currentSection) {
          const rememberedId = getRememberedSectionFocus(targetSection);
          if (rememberedId) {
            const rememberedEl = nodes.find(
              (n) =>
                n.dataset["tvId"] === rememberedId &&
                n.closest<HTMLElement>("[data-tv-section]")?.dataset["tvSection"] === targetSection,
            );
            if (rememberedEl) {
              next = rememberedEl;
            }
          }
        }
      }

      if (next) {
        next.focus({ preventScroll: true });
        scrollElementComfortably(next, settings.performanceMode);
        playSound("move");
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    activeFocusTrap,
    focusSidebar,
    getRememberedSectionFocus,
    isTVMode,
    playSound,
    quickMenuOpen,
    screensaverActive,
    searchOpen,
    setQuickMenuOpen,
    setScreensaverActive,
    setSearchOpen,
    setSidebarExpanded,
    settings.performanceMode,
    sidebarExpanded,
    touchActivity,
  ]);
}
