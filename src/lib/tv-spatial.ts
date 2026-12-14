export type SpatialDirection = "up" | "down" | "left" | "right";

export interface SpatialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SpatialCandidate<T = string> {
  id: T;
  rect: SpatialRect;
  sectionId?: string | undefined;
}

function centerOf(r: SpatialRect): { x: number; y: number } {
  return {
    x: r.left + r.width / 2,
    y: r.top + r.height / 2,
  };
}

/**
 * Pure 2D spatial navigation geometry engine for 10-Foot Smart TV D-Pad movement.
 * Prefers elements in the directional cone with strong alignment on the orthogonal axis.
 */
export function findNextFocusable<T>(
  currentRect: SpatialRect,
  candidates: readonly SpatialCandidate<T>[],
  direction: SpatialDirection,
  currentSectionId?: string | null,
): T | null {
  const origin = centerOf(currentRect);
  let bestId: T | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    const r = cand.rect;
    if (r.width <= 0 || r.height <= 0) continue;
    const c = centerOf(r);
    const dx = c.x - origin.x;
    const dy = c.y - origin.y;

    let primaryDist = 0;
    let secondaryDist = 0;
    let overlapsOrthogonal = false;

    switch (direction) {
      case "right": {
        if (dx <= 4) continue;
        primaryDist = Math.max(0, r.left - currentRect.right) + dx * 0.35;
        secondaryDist = Math.abs(dy);
        overlapsOrthogonal = r.bottom > currentRect.top + 4 && r.top < currentRect.bottom - 4;
        break;
      }
      case "left": {
        if (dx >= -4) continue;
        primaryDist = Math.max(0, currentRect.left - r.right) + Math.abs(dx) * 0.35;
        secondaryDist = Math.abs(dy);
        overlapsOrthogonal = r.bottom > currentRect.top + 4 && r.top < currentRect.bottom - 4;
        break;
      }
      case "down": {
        if (dy <= 4) continue;
        primaryDist = Math.max(0, r.top - currentRect.bottom) + dy * 0.35;
        secondaryDist = Math.abs(dx);
        overlapsOrthogonal = r.right > currentRect.left + 4 && r.left < currentRect.right - 4;
        break;
      }
      case "up": {
        if (dy >= -4) continue;
        primaryDist = Math.max(0, currentRect.top - r.bottom) + Math.abs(dy) * 0.35;
        secondaryDist = Math.abs(dx);
        overlapsOrthogonal = r.right > currentRect.left + 4 && r.left < currentRect.right - 4;
        break;
      }
    }

    // Weight orthogonal misalignment heavily when elements don't overlap along the perpendicular axis
    const orthogonalWeight = overlapsOrthogonal ? 0.85 : 2.85;
    let score = primaryDist + secondaryDist * orthogonalWeight;

    // Slight preference for staying within the same horizontal carousel/row on left/right
    if (
      (direction === "left" || direction === "right") &&
      currentSectionId &&
      cand.sectionId === currentSectionId
    ) {
      score *= 0.72;
    }

    if (score < bestScore) {
      bestScore = score;
      bestId = cand.id;
    }
  }

  return bestId;
}

export function keyToDirection(key: string): SpatialDirection | null {
  switch (key) {
    case "ArrowUp":
    case "Up":
      return "up";
    case "ArrowDown":
    case "Down":
      return "down";
    case "ArrowLeft":
    case "Left":
      return "left";
    case "ArrowRight":
    case "Right":
      return "right";
    default:
      return null;
  }
}
