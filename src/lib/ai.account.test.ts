/**
 * Régression : l'assistant IA doit réellement lire l'historique et la liste du
 * compte connecté.
 *
 * Bug corrigé : `watch_history` et `watch_list` sont rattachés à un PROFIL
 * (`profile_id`) et non au compte (`user_id`). L'ancien code interrogeait
 * `.eq("user_id", …)` et recevait donc toujours 0 ligne.
 */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const PROFILE_ID = "11111111-1111-1111-1111-111111111111";
  const OTHER_PROFILE_ID = "22222222-2222-2222-2222-222222222222";
  const USER_ID = "999999999999999999";

  const tables: Record<string, Record<string, unknown>[]> = {
    profiles: [{ id: PROFILE_ID, user_id: USER_ID, name: "Principal" }],
    user_settings: [
      {
        user_id: USER_ID,
        theme: "midnight",
        active_profile_id: PROFILE_ID,
        preferred_language: "fr",
        autoplay: true,
      },
    ],
    watch_history: [
      {
        profile_id: PROFILE_ID,
        anime_id: 21225,
        title: "KAGEWANI",
        episode: 3,
        progress_seconds: 1440,
        updated_at: "2026-12-02T10:00:00.000Z",
      },
      {
        profile_id: PROFILE_ID,
        anime_id: 21636,
        title: "Kagewani II",
        episode: 2,
        progress_seconds: 1200,
        updated_at: "2026-12-01T10:00:00.000Z",
      },
      {
        // Doit être ignoré : appartient à un autre profil.
        profile_id: OTHER_PROFILE_ID,
        anime_id: 1,
        title: "Autre profil",
        episode: 99,
        progress_seconds: 60,
        updated_at: "2026-11-01T10:00:00.000Z",
      },
    ],
    watch_list: [
      {
        profile_id: PROFILE_ID,
        anime_id: 21225,
        title: "KAGEWANI",
        status: "completed",
        score: 8,
        is_favorite: true,
      },
      {
        profile_id: PROFILE_ID,
        anime_id: 21636,
        title: "Kagewani II",
        status: "watching",
        score: null,
        is_favorite: false,
      },
      {
        profile_id: PROFILE_ID,
        anime_id: 30276,
        title: "One Punch Man",
        status: "plan_to_watch",
        score: null,
        is_favorite: false,
      },
    ],
  };

  const queries: { table: string; filter: string; column?: string }[] = [];
  const state: { session: Record<string, unknown> | null } = { session: null };

  function builder(table: string) {
    let column: string | undefined;
    let values: unknown[] | undefined;
    const chain = {
      select: () => chain,
      limit: () => chain,
      order: () => chain,
      in: (col: string, vals: unknown[]) => {
        column = col;
        values = vals;
        queries.push({ table, filter: "in", column: col });
        return chain;
      },
      eq: (col: string, val: unknown) => {
        column = col;
        values = [val];
        queries.push({ table, filter: "eq", column: col });
        return chain;
      },
      maybeSingle: () => {
        const row = tables[table]?.[0] ?? null;
        return Promise.resolve({ data: row, error: null });
      },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
        let rows = tables[table] ?? [];
        if (column === "profile_id" && Array.isArray(values)) {
          rows = rows.filter((row) => values!.includes(row["profile_id"]));
        } else if (column === "user_id") {
          if (table === "profiles") {
            // `profiles` a bien une colonne user_id : c'est le point d'entrée.
            rows = rows.filter((row) => values!.includes(row["user_id"]));
          } else {
            // watch_history / watch_list n'ont pas de user_id : le vrai Supabase
            // renvoie une erreur, et l'ancien code n'obtenait donc jamais de ligne.
            return Promise.resolve({
              data: null,
              error: { message: `column ${table}.user_id does not exist` },
            }).then(resolve, reject);
          }
        }
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      },
    };
    return chain;
  }

  const client = { from: (table: string) => builder(table) };
  return { PROFILE_ID, USER_ID, tables, queries, state, client };
});

vi.mock("./supabase.server", () => ({ getSupabaseServer: () => h.client }));
vi.mock("./auth.server", () => ({ getSessionFromRequest: () => h.state.session }));

const { loadAccountSnapshot } = await import("./ai.server");

function request(): Request {
  return new Request("http://localhost/api/ai/status");
}

describe("loadAccountSnapshot", () => {
  it("lit l'historique et la liste du profil du compte connecté", async () => {
    h.queries.length = 0;
    h.state.session = {
      discordId: h.USER_ID,
      username: "testeur",
      globalName: "Testeur",
      avatar: null,
    };

    const snapshot = await loadAccountSnapshot(request());

    // La session est bien reconnue.
    expect(snapshot.authenticated).toBe(true);
    expect(snapshot.globalName).toBe("Testeur");
    expect(snapshot.activeProfile).toBe("Principal");
    expect(snapshot.profiles).toEqual(["Principal"]);
    expect(snapshot.theme).toBe("midnight");

    // Le correctif : les tables sont interrogées par profile_id, pas user_id.
    expect(h.queries).toContainEqual({
      table: "watch_history",
      filter: "in",
      column: "profile_id",
    });
    expect(h.queries).toContainEqual({
      table: "watch_list",
      filter: "in",
      column: "profile_id",
    });
    expect(h.queries.some((q) => q.table === "watch_history" && q.column === "user_id")).toBe(
      false,
    );

    // Les données remontent réellement (les lignes d'un autre profil sont exclues).
    expect(snapshot.stats?.historyEntries).toBe(2);
    expect(snapshot.stats?.episodesWatched).toBe(5);
    expect(snapshot.stats?.minutesWatched).toBe(44);
    expect(snapshot.stats?.completed).toBe(1);
    expect(snapshot.stats?.watching).toBe(1);
    expect(snapshot.stats?.planned).toBe(1);
    expect(snapshot.stats?.favorites).toBe(1);

    expect(snapshot.recentHistory?.map((item) => item.title)).toEqual([
      "KAGEWANI",
      "Kagewani II",
    ]);
    expect(snapshot.recentHistory?.[0]).toMatchObject({
      anilistId: 21225,
      episode: 3,
      season: null,
    });
    expect(snapshot.favorites).toEqual([{ anilistId: 21225, title: "KAGEWANI" }]);
    expect(snapshot.list?.map((item) => item.status)).toEqual([
      "completed",
      "watching",
      "plan_to_watch",
    ]);

    // Aucune erreur de lecture à signaler.
    expect(snapshot.diagnostics?.profileIds).toBe(1);
    expect(snapshot.diagnostics?.tables).toEqual({});
  });

  it("ne tente aucune requête quand l'utilisateur n'est pas connecté", async () => {
    h.queries.length = 0;
    h.state.session = null;

    const snapshot = await loadAccountSnapshot(request());

    expect(snapshot.authenticated).toBe(false);
    expect(snapshot.stats).toBeUndefined();
    expect(snapshot.recentHistory).toBeUndefined();
    expect(h.queries).toHaveLength(0);
  });
});
