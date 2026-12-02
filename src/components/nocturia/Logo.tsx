import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-5 w-5 text-primary", className)} aria-hidden="true">
      <path fill="currentColor" d="M14.5 3.2A9 9 0 1 0 20.8 15a7.2 7.2 0 0 1-6.3-11.8Z" />
      <circle cx="19" cy="5" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-extrabold tracking-tight",
        size === "lg" ? "text-3xl" : "text-[15px]",
        className,
      )}
    >
      <LogoMark className={size === "lg" ? "h-8 w-8" : "h-5 w-5"} />
      Nocturia
    </span>
  );
}
