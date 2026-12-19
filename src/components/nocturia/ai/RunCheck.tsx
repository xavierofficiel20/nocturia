import * as React from "react";
import { cn } from "@/lib/utils";
import { useThemePreferences } from "@/lib/theme";

export type RunCheckStatus = "queued" | "running" | "done" | "error";

export interface RunCheckProps extends Omit<React.ComponentProps<"svg">, "children"> {
  status: RunCheckStatus;
  /** Rendered size in px. Default 16. */
  size?: number;
  /** Accessible names. */
  labels?: Partial<Record<RunCheckStatus, string>>;
}

// Geometry on the 24x24 grid: one pen path per ending (ring -> lead -> mark).
const R = 9;
const RING = 2 * Math.PI * R;

const dist = (a: number[], b: number[]) =>
  Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0));

const D = R * Math.SQRT1_2;
const X0 = [12 - D, 12 - D];
const crossLead = dist(X0, [8.75, 8.75]);
const crossBar = dist([8.75, 8.75], [15.25, 15.25]);

const CHECK = [
  [3, 12],
  [8, 12.4],
  [10.75, 15.25],
  [16.5, 8.75],
];

const checkLead = dist(CHECK[0] as number[], CHECK[1] as number[]);
const checkMark =
  dist(CHECK[1] as number[], CHECK[2] as number[]) +
  dist(CHECK[2] as number[], CHECK[3] as number[]);

const CLOSE_MS = 240;
const TRAVEL_MS = 460;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const DEFAULT_LABELS: Record<RunCheckStatus, string> = {
  queued: "En file",
  running: "En cours",
  done: "Terminé",
  error: "Échec",
};

const crossPath = `M${X0.join(" ")}A9 9 0 1 1 ${12 + D} ${12 + D}A9 9 0 1 1 ${X0.join(" ")}L8.75 8.75L15.25 15.25`;
const checkPath = `M3 12A9 9 0 1 1 21 12A9 9 0 1 1 3 12L${CHECK.slice(1)
  .map((p) => p.join(" "))
  .join("L")}`;

const STATUS_COLOR: Record<RunCheckStatus, string> = {
  queued: "#71717a",
  running: "#a855f7",
  done: "#34d399",
  error: "#fb7185",
};

/**
 * Animated SVG status mark for AI agent steps and tool calls.
 * Spins & breathes while running, then smoothly closes the ring and draws
 * into a check (done) or cross (error). Uses Nocturia's in-app reducedMotion setting.
 */
export function RunCheck({ status, size = 16, labels, className, style, ...props }: RunCheckProps) {
  const { preferences } = useThemePreferences();
  const reduced = preferences.reducedMotion === true;

  const spinRef = React.useRef<SVGCircleElement>(null);
  const penRef = React.useRef<SVGPathElement>(null);
  const barRef = React.useRef<SVGPathElement>(null);
  const shown = React.useRef<RunCheckStatus>(status);

  React.useEffect(() => {
    const spin = spinRef.current;
    const pen = penRef.current;
    const bar = barRef.current;
    if (!spin || !pen || !bar) return;

    const from = shown.current;
    shown.current = status;
    let frame = 0;

    const settled = (s: RunCheckStatus) => {
      spin.style.opacity = s === "running" || s === "queued" ? "1" : "0";
      spin.setAttribute("stroke-dasharray", s === "queued" ? "1.6 3.1" : `${RING * 0.3} ${RING}`);
      pen.style.opacity = s === "done" || s === "error" ? "1" : "0";
      const total = s === "error" ? RING + crossLead + crossBar : RING + checkLead + checkMark;
      const mark = s === "error" ? crossBar : checkMark;
      pen.setAttribute("stroke-dasharray", `${mark} ${total + 4}`);
      pen.setAttribute("stroke-dashoffset", String(-(total - mark)));
      bar.style.opacity = s === "error" ? "1" : "0";
      bar.setAttribute("stroke-dashoffset", "0");
    };

    if (status === "running") {
      settled("running");
      if (reduced) return;
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = (now - t0) / 1000;
        const length = RING * (0.16 + 0.5 * (0.5 - 0.5 * Math.cos(t * Math.PI * 1.25)));
        spin.setAttribute("stroke-dasharray", `${length} ${RING}`);
        spin.setAttribute("transform", `rotate(${(t * 400) % 360} 12 12)`);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    const finishing = (status === "done" || status === "error") && from !== status;
    if (!finishing || reduced || from === "done" || from === "error") {
      settled(status);
      if (finishing && typeof pen.animate === "function") {
        const node = status === "done" || status === "error" ? pen : spin;
        node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      }
      return;
    }

    const error = status === "error";
    const lead = error ? crossLead : checkLead;
    const mark = error ? crossBar : checkMark;
    const total = RING + lead + mark;
    const startLength =
      Number.parseFloat(spin.getAttribute("stroke-dasharray") ?? "0") || RING * 0.3;
    const startAngle = Number.parseFloat(
      /rotate\(([-\d.]+)/.exec(spin.getAttribute("transform") ?? "")?.[1] ?? "0",
    );

    pen.style.opacity = "0";
    bar.style.opacity = "0";
    bar.setAttribute("stroke-dashoffset", String(crossBar));
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = now - t0;
      if (t < CLOSE_MS) {
        const k = easeOut(t / CLOSE_MS);
        spin.style.opacity = "1";
        spin.setAttribute("stroke-dasharray", `${startLength + (RING - startLength) * k} ${RING}`);
        spin.setAttribute("transform", `rotate(${startAngle + 140 * k} 12 12)`);
      } else {
        spin.style.opacity = "0";
        pen.style.opacity = "1";
        const k = easeInOut(Math.min(1, (t - CLOSE_MS) / TRAVEL_MS));
        const visible = RING + (mark - RING) * k;
        const start = (total - mark) * k;
        pen.setAttribute("stroke-dasharray", `${visible} ${total + 4}`);
        pen.setAttribute("stroke-dashoffset", String(-start));
        if (error) {
          const b = Math.min(1, Math.max(0, (t - CLOSE_MS - TRAVEL_MS * 0.55) / 220));
          bar.style.opacity = b > 0 ? "1" : "0";
          bar.setAttribute("stroke-dashoffset", String(crossBar * (1 - easeOut(b))));
        }
        if (t >= CLOSE_MS + TRAVEL_MS + (error ? 120 : 0)) {
          settled(status);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, reduced]);

  const ariaLabel = labels?.[status] ?? DEFAULT_LABELS[status];
  const strokeColor = STATUS_COLOR[status];

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0 overflow-visible", className)}
      style={{ color: strokeColor, transition: "color 220ms ease", ...style }}
      data-status={status}
      {...props}
    >
      <circle
        cx="12"
        cy="12"
        r={R}
        strokeOpacity={status === "running" ? 0.22 : status === "queued" ? 0.16 : 0}
      />
      <circle ref={spinRef} cx="12" cy="12" r={R} />
      <path ref={penRef} d={status === "error" ? crossPath : checkPath} />
      <path
        ref={barRef}
        d="M15.25 8.75L8.75 15.25"
        strokeDasharray={`${crossBar} ${crossBar + 2}`}
        strokeDashoffset={crossBar}
      />
    </svg>
  );
}
