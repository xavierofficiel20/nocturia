import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { homeQuery, titleOf, scoreOf } from "@/lib/anilist";
import { useTV } from "@/lib/tv-context";
import { useSiteConfig } from "@/lib/site-config";
import { useThemePreferences } from "@/lib/theme";

export function TVScreensaver() {
  const { screensaverActive, setScreensaverActive, settings } = useTV();
  const { siteConfig } = useSiteConfig();
  const { preferences } = useThemePreferences();
  const { data } = useQuery({
    ...homeQuery(siteConfig.catalogPrimarySource),
    enabled: screensaverActive,
  });

  const slides = (data?.trending.media ?? []).filter((m) =>
    Boolean(m.bannerImage || m.coverImage.extraLarge),
  );
  const [index, setIndex] = useState(0);
  const [clock, setClock] = useState({ time: "", date: "" });

  useEffect(() => {
    if (!screensaverActive) return;
    const tick = () => {
      const now = new Date();
      setClock({
        time: now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
        date: now.toLocaleDateString("fr-FR", {
          weekday: "long",
          day: "numeric",
          month: "long",
        }),
      });
    };
    tick();
    const tId = window.setInterval(tick, 10_000);
    return () => window.clearInterval(tId);
  }, [screensaverActive]);

  useEffect(() => {
    if (!screensaverActive || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [screensaverActive, slides.length]);

  if (!screensaverActive) return null;

  const current = slides[index % Math.max(1, slides.length)];
  const artwork = current?.bannerImage ?? current?.coverImage.extraLarge ?? null;
  const title = current ? titleOf(current, preferences.titleFormat) : "Nocturia Salon TV";
  const score = current ? scoreOf(current) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Écran de veille Nocturia"
      onClick={() => setScreensaverActive(false)}
      className="fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-black select-none"
    >
      {artwork ? (
        <img
          key={current?.id}
          src={artwork}
          alt={title}
          referrerPolicy="no-referrer"
          className={
            settings.performanceMode
              ? "absolute inset-0 h-full w-full object-cover opacity-55"
              : "tv-ken-burns absolute inset-0 h-full w-full object-cover opacity-65"
          }
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0a0814] via-[#130e24] to-black" />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/30" />

      <div className="relative z-10 flex h-full flex-col justify-between p-14">
        <div className="flex items-start justify-between">
          <p className="font-serif text-2xl font-medium tracking-tight text-white/85">Nocturia</p>
          <div className="text-right">
            <p className="font-mono text-6xl font-semibold tracking-tight text-white tabular-nums">
              {clock.time}
            </p>
            <p className="mt-1 text-base capitalize text-white/75">{clock.date}</p>
          </div>
        </div>

        <div className="flex items-end justify-between gap-8">
          <div className="max-w-3xl">
            <p className="font-mono text-xs text-primary">Tendance de la semaine</p>
            <h2 className="mt-2 font-serif text-5xl font-medium leading-tight text-balance text-white">
              {title}
            </h2>
            {current ? (
              <p className="mt-2 font-mono text-sm text-white/75 tabular-nums">
                {[
                  score ? `★ ${score}` : null,
                  current.seasonYear,
                  current.episodes ? `${current.episodes} épisodes` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>

          <p className="rounded-xl border border-white/15 bg-black/50 px-4 py-2 text-sm text-white/80">
            Appuyez sur une touche pour reprendre
          </p>
        </div>
      </div>
    </div>
  );
}
