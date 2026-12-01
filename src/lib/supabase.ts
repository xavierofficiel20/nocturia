/* ============================================================================
  Client Supabase — initialisation sécurisée
  Si les variables d'environnement manquent, supabase = null et le site
  continue de fonctionner en localStorage uniquement.
============================================================================ */

// Supabase est strictement serveur. Ce module ne doit jamais être utilisé dans le navigateur.
export const isSupabaseConfigured = false;
export const supabase = null;
