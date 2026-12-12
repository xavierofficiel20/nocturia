import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-5 w-5 text-primary", className)} aria-hidden="true">
      <path fill="currentColor" d="M14.5 3.2A9 9 0 1 0 20.8 15a7.2 7.2 0 0 1-6.3-11.8Z" />
      <circle cx="19" cy="5" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 font-serif font-medium tracking-[-0.02em] text-foreground whitespace-nowrap shrink-0",
        size === "lg" ? "text-3xl" : "text-[19px]",
        className,
      )}
    >
      <LogoMark className={size === "lg" ? "h-7 w-7" : "h-[18px] w-[18px]"} />
      <span>Nocturia</span>
    </span>
  );
}
