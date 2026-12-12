/* ============================================================================
  Client Supabase — CÔTÉ SERVEUR UNIQUEMENT (TanStack Start / Nitropack)
  Utilise SUPABASE_SERVICE_ROLE_KEY (jamais exposé au navigateur).
  Configuration : persistSession=false, autoRefreshToken=false.
============================================================================ */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = (
  process.env["SUPABASE_URL"] ??
  process.env["NEXT_PUBLIC_SUPABASE_URL"] ??
  process.env["VITE_SUPABASE_URL"] ??
  ""
).trim();
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env["SUPABASE_SERVICE_ROLE_KEY"] ??
  process.env["SUPABASE_SECRET_KEY"] ??
  ""
).trim();

export const isSupabaseServerConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

if (!isSupabaseServerConfigured) {
  console.warn(
    "[Supabase Server] ⚠️ SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant — mode dégradé sans BDD.",
  );
}

/**
 * Client Supabase côté serveur avec la clé service_role.
 * Ne JAMAIS importer ce fichier côté client (navigateur).
 * Utilise `persistSession: false` et `autoRefreshToken: false` car on gère
 * l'authentification via nos propres cookies de session Discord.
 */
export const supabaseServer: SupabaseClient | null = isSupabaseServerConfigured
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null;

/**
 * Retourne le client Supabase serveur s'il est configuré, sinon null.
 */
export function getOptionalSupabaseServer(): SupabaseClient | null {
  return supabaseServer;
}

/**
 * Helper pour obtenir le client Supabase serveur avec vérification.
 * Lance une erreur explicite si non configuré.
 */
export function getSupabaseServer(): SupabaseClient {
  if (!supabaseServer) {
    throw new Error(
      "[Supabase Server] Client non initialisé — vérifiez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY",
    );
  }
  return supabaseServer;
}
