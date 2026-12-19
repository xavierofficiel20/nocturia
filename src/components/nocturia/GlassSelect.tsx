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
        "relative flex h-10 min-w-0 items-center justify-between gap-2 rounded-full border border-white/18 bg-white/[0.08] pl-4 pr-9 text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-200 hover:border-white/34 hover:bg-white/[0.14] focus-within:border-white/40 focus-within:bg-white/[0.16]",
        className,
      )}
    >
      <span className="shrink-0 font-mono text-[10px] tracking-[0.1em] text-white/55 uppercase">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent text-right text-[13px] font-medium text-white outline-hidden"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#0e1018] text-white">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 h-3.5 w-3.5 text-white/65" />
    </label>
  );
}
