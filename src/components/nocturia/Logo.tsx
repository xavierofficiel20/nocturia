import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn(
        "h-5 w-5 overflow-visible text-primary transition-transform duration-300 ease-out group-hover:-rotate-12 group-hover:scale-110",
        className,
      )}
      aria-hidden="true"
    >
      <path fill="currentColor" d="M14.5 3.2A9 9 0 1 0 20.8 15a7.2 7.2 0 0 1-6.3-11.8Z" />
      <circle
        cx="19"
        cy="5"
        r="1.4"
        fill="currentColor"
        className="origin-[19px_5px] transition-transform duration-300 group-hover:scale-125 motion-safe:animate-[pulse_3s_ease-in-out_infinite]"
      />
    </svg>
  );
}

export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-2 font-logo font-semibold tracking-[-0.025em] whitespace-nowrap text-foreground",
        size === "lg" ? "text-[34px]" : "text-[20px]",
        className,
      )}
    >
      <LogoMark className={size === "lg" ? "h-7 w-7" : "h-[18px] w-[18px]"} />
      <span className="transition-colors duration-200 group-hover:text-white">Nocturia</span>
    </span>
  );
}
