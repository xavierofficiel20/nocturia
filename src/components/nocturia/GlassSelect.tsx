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
        "glass relative flex h-11 min-w-0 items-center gap-2 rounded-xl pl-3.5 pr-9 transition focus-within:border-primary focus-within:ring-3 focus-within:ring-ring",
        className,
      )}
    >
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent text-sm font-semibold outline-hidden"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" />
    </label>
  );
}
