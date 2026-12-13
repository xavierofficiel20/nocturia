import { getOptionalSupabaseServer } from "./supabase.server";
import {
  applyAdminPreset,
  diffFeatureConfigs,
  getDefaultFeatureValues,
  validateFeaturePatch,
  type AdminFeatureValue,
} from "./admin-features";
import { buildPublicSiteConfig, type PublicSiteConfig } from "./admin-site-config";

export interface AdminConfigMeta {
  updatedAt: string | null;
  updatedBy: string | null;
  preset: string;
}

export interface AdminConfigStorageStatus {
  storage: "supabase" | "memory";
  persisted: boolean;
  error: string | null;
}

let ADMIN_CONFIG: Record<string, AdminFeatureValue> = getDefaultFeatureValues();
let ADMIN_CONFIG_META: AdminConfigMeta = {
  updatedAt: null,
  updatedBy: null,
  preset: "production",
};
let adminConfigHydratedFromDb = false;
let lastStorageStatus: AdminConfigStorageStatus = {
  storage: "memory",
  persisted: false,
  error: null,
};

export function resetAdminConfigStateForTests(): void {
  ADMIN_CONFIG = getDefaultFeatureValues();
  ADMIN_CONFIG_META = {
    updatedAt: null,
    updatedBy: null,
    preset: "production",
  };
  adminConfigHydratedFromDb = false;
  lastStorageStatus = {
    storage: "memory",
    persisted: false,
    error: null,
  };
}

export function getAdminFeatureValues(): Record<string, AdminFeatureValue> {
  return ADMIN_CONFIG;
}

export function getAdminFeatureValue(key: string): AdminFeatureValue | undefined {
  return ADMIN_CONFIG[key];
}

export function getAdminConfigMeta(): AdminConfigMeta {
  return ADMIN_CONFIG_META;
}

export function getAdminConfigStorageStatus(): AdminConfigStorageStatus {
  return lastStorageStatus;
}

export async function ensureAdminConfigLoaded(): Promise<void> {
  if (adminConfigHydratedFromDb) return;
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    lastStorageStatus = {
      storage: "memory",
      persisted: false,
      error: "Supabase non configuré",
    };
    return;
  }

  try {
    const { data, error } = await supabase
      .from("admin_config")
      .select("config_values, preset, updated_at, updated_by")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("[Admin Config] Erreur lecture table admin_config:", error.message);
      lastStorageStatus = {
        storage: "memory",
        persisted: false,
        error: error.message,
      };
      return;
    }

    adminConfigHydratedFromDb = true;
    lastStorageStatus = {
      storage: "supabase",
      persisted: true,
      error: null,
    };

    if (!data) return;

    const rawValues =
      data.config_values &&
      typeof data.config_values === "object" &&
      !Array.isArray(data.config_values)
        ? (data.config_values as Record<string, unknown>)
        : {};
    const { validPatch } = validateFeaturePatch(rawValues, true);
    ADMIN_CONFIG = { ...getDefaultFeatureValues(), ...validPatch };
    ADMIN_CONFIG_META = {
      updatedAt: data.updated_at ? String(data.updated_at) : null,
      updatedBy: data.updated_by ? String(data.updated_by) : null,
      preset: data.preset ? String(data.preset) : "production",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur lecture admin_config";
    console.error("[Admin Config] Exception lecture admin_config:", message);
    lastStorageStatus = {
      storage: "memory",
      persisted: false,
      error: message,
    };
  }
}

export async function saveAdminConfigToDb(): Promise<AdminConfigStorageStatus> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    lastStorageStatus = {
      storage: "memory",
      persisted: false,
      error: "Supabase non configuré",
    };
    return lastStorageStatus;
  }

  try {
    const { error } = await supabase.from("admin_config").upsert(
      {
        id: 1,
        config_values: ADMIN_CONFIG,
        preset: ADMIN_CONFIG_META.preset,
        updated_at: ADMIN_CONFIG_META.updatedAt ?? new Date().toISOString(),
        updated_by: ADMIN_CONFIG_META.updatedBy,
      },
      { onConflict: "id" },
    );

    if (error) {
      console.error("[Admin Config] Échec sauvegarde Supabase admin_config:", error.message);
      lastStorageStatus = {
        storage: "memory",
        persisted: false,
        error: error.message,
      };
      return lastStorageStatus;
    }

    adminConfigHydratedFromDb = true;
    lastStorageStatus = {
      storage: "supabase",
      persisted: true,
      error: null,
    };
    return lastStorageStatus;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur sauvegarde admin_config";
    console.error("[Admin Config] Exception sauvegarde Supabase admin_config:", message);
    lastStorageStatus = {
      storage: "memory",
      persisted: false,
      error: message,
    };
    return lastStorageStatus;
  }
}

export async function applyConfigPatchToStore(
  patch: Record<string, AdminFeatureValue>,
  actorName: string,
): Promise<{
  values: Record<string, AdminFeatureValue>;
  meta: AdminConfigMeta;
  modifiedCount: number;
  storage: AdminConfigStorageStatus;
}> {
  await ensureAdminConfigLoaded();
  ADMIN_CONFIG = { ...ADMIN_CONFIG, ...patch };
  ADMIN_CONFIG_META = {
    updatedAt: new Date().toISOString(),
    updatedBy: actorName,
    preset: "custom",
  };
  const storage = await saveAdminConfigToDb();
  const diffs = diffFeatureConfigs(ADMIN_CONFIG);
  return {
    values: ADMIN_CONFIG,
    meta: ADMIN_CONFIG_META,
    modifiedCount: diffs.length,
    storage,
  };
}

export async function applyPresetToStore(
  presetId: string,
  actorName: string,
): Promise<{
  values: Record<string, AdminFeatureValue>;
  meta: AdminConfigMeta;
  modifiedCount: number;
  storage: AdminConfigStorageStatus;
}> {
  await ensureAdminConfigLoaded();
  ADMIN_CONFIG = applyAdminPreset(presetId, ADMIN_CONFIG);
  ADMIN_CONFIG_META = {
    updatedAt: new Date().toISOString(),
    updatedBy: actorName,
    preset: presetId,
  };
  const storage = await saveAdminConfigToDb();
  const diffs = diffFeatureConfigs(ADMIN_CONFIG);
  return {
    values: ADMIN_CONFIG,
    meta: ADMIN_CONFIG_META,
    modifiedCount: diffs.length,
    storage,
  };
}

export async function getPublicSiteConfigFromStore(): Promise<PublicSiteConfig> {
  await ensureAdminConfigLoaded();
  return buildPublicSiteConfig(ADMIN_CONFIG);
}
