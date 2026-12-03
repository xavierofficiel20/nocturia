import { useChristmasTheme } from "@/context/ChristmasThemeContext";

export function ChristmasGarland() {
  const { mode, isOff } = useChristmasTheme();
  const enabled = mode !== "off";

  if (!enabled) return null;

  return (
    <div
      className="fixed inset-x-0 top-0 z-30 flex justify-center px-3 pointer-events-none"
      aria-hidden="true"
    >
      <div className="flex gap-0.5 py-1">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((i) => (
          <div
            key={i}
            className="christmas-led h-1.5 w-1.5 rounded-full"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}
