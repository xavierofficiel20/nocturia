import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}

export function GlassSelect({ label, value, onChange, options, className }: Props) {
  return (
    <label
      className={cn(
        "relative flex h-11 min-w-0 items-center justify-between gap-2 rounded-full border border-white/[0.11] bg-[#111116]/90 pl-4 pr-9 backdrop-blur-md transition-colors duration-150 hover:border-white/25 focus-within:border-primary",
        className,
      )}
    >
      <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent text-right text-[13.5px] font-medium text-foreground outline-hidden"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-muted-foreground" />
    </label>
  );
}
