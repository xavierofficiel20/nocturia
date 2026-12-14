"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, CheckCheck, Clock, Sparkles } from "lucide-react";
import { mediaByIdsQuery } from "@/lib/anilist";
import { useProfile } from "@/lib/profiles";
import { buildEpisodeNotifications, type NotificationItem } from "@/lib/nocturia-pro";
import { cn } from "@/lib/utils";

const READ_STORAGE_KEY = "nocturia:read-notifs.v1";

interface RawServerNotification {
  id?: string;
  kind?: NotificationItem["kind"];
  title?: string;
  body?: string;
  link_path?: string;
  linkPath?: string;
  created_at?: string;
  createdAt?: number | string;
  is_read?: boolean;
  read?: boolean;
}

export function NotificationCenter({ floatingNav }: { floatingNav?: boolean }) {
  const { watchList } = useProfile();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [serverNotifs, setServerNotifs] = useState<NotificationItem[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(READ_STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setReadIds(saved.filter((x): x is string => typeof x === "string"));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const watchingIds = useMemo(
    () => watchList.filter((w) => w.status === "En cours").map((w) => w.animeId),
    [watchList],
  );
  const watchingQuery = useQuery({
    ...mediaByIdsQuery(watchingIds, "navbar-notifs"),
    enabled: watchingIds.length > 0,
  });

  useEffect(() => {
    if (!open) return;
    void fetch("/api/notifications", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { ok?: boolean; notifications?: RawServerNotification[] } | null) => {
        if (json?.ok && Array.isArray(json.notifications)) {
          const normalized: NotificationItem[] = json.notifications
            .filter((n): n is RawServerNotification => Boolean(n && n.id && n.title))
            .map((n) => ({
              id: String(n.id),
              kind: n.kind ?? "system",
              title: String(n.title),
              body: String(n.body ?? ""),
              linkPath: String(n.linkPath ?? n.link_path ?? "/"),
              createdAt:
                typeof n.createdAt === "number"
                  ? n.createdAt
                  : Date.parse(String(n.createdAt ?? n.created_at ?? "")) || Date.now(),
              read: Boolean(n.read ?? n.is_read),
            }));
          setServerNotifs(normalized);
        }
      })
      .catch(() => {});
  }, [open]);

  const notifications = useMemo(() => {
    const readSet = new Set(readIds);
    const epNotifs = buildEpisodeNotifications(watchList, watchingQuery.data ?? [], readSet);
    const mergedServer = serverNotifs.map((n) => ({
      ...n,
      read: n.read || readSet.has(n.id),
    }));
    return [...mergedServer, ...epNotifs];
  }, [watchList, watchingQuery.data, serverNotifs, readIds]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)])).slice(-200);
    setReadIds(allIds);
    try {
      window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(allIds));
    } catch {
      // ignore
    }
    void fetch("/api/notifications", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ markAllRead: true }),
    }).catch(() => {});
  };

  return (
    <div ref={panelRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Centre de notifications"
        aria-expanded={open}
        data-testid="navbar-notifications-btn"
        className={cn(
          "relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/[0.11] bg-white/[0.04] text-muted-foreground backdrop-blur-md transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95",
          floatingNav && "lg:h-9 lg:w-9",
        )}
      >
        <Bell className={cn(floatingNav ? "h-4 w-4 lg:h-3.5 lg:w-3.5" : "h-4 w-4")} />
        {unreadCount > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 grid min-h-[16px] min-w-[16px] place-items-center rounded-full bg-primary px-1 font-mono text-[9.5px] font-bold text-primary-foreground tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          data-testid="navbar-notifications-panel"
          className="absolute right-0 top-12 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.1] bg-[#111118]/98 p-3 shadow-[0_24px_56px_-16px_rgba(0,0,0,0.85)] backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
              Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <CheckCheck className="h-3 w-3" /> Tout lire
              </button>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-6 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-primary/70" />
              <p className="mt-2 text-xs font-medium text-foreground">Tout est à jour</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Les nouveaux épisodes de tes animés « En cours » apparaîtront ici automatiquement.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto">
              {notifications.slice(0, 10).map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.linkPath as "/"}
                    onClick={() => {
                      setOpen(false);
                      if (!n.read) {
                        const next = Array.from(new Set([...readIds, n.id]));
                        setReadIds(next);
                        try {
                          window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
                        } catch {
                          // ignore
                        }
                      }
                    }}
                    className={cn(
                      "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-white/[0.05]",
                      n.read
                        ? "border-transparent bg-transparent opacity-75"
                        : "border-white/[0.08] bg-white/[0.04]",
                    )}
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{n.body}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-2 border-t border-white/[0.08] pt-2 text-center">
            <Link
              to="/saison"
              search={{ mode: "personal" }}
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-primary hover:underline"
            >
              Voir mon planning des sorties →
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
