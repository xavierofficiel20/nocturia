import { OWNER_DISCORD_ID } from "./admin-features";

export type BanEvasionReason =
  | "vpn_ip_change"
  | "new_device_on_banned_ip"
  | "new_account_on_banned_device"
  | "ban_cookie_recovery";

export interface BanShieldRecord {
  id: string;
  discordId: string | null;
  username: string | null;
  ips: string[];
  fingerprints: string[];
  reason: string;
  bannedBy: string;
  startedAt: string;
  expiresAt: string | null;
  durationLabel: string | null;
  evasionCount: number;
  lastEvasionAt: string | null;
  lastSeenIp: string | null;
}

export interface UserNetworkHistory {
  ips: string[];
  fingerprints: string[];
  lastSeenAt: string;
}

export interface BanShieldStoreState {
  records: BanShieldRecord[];
  userNetworks: Record<string, UserNetworkHistory>;
}

const MAX_RECORDS = 1000;
const MAX_IPS_PER_RECORD = 32;
const MAX_FPS_PER_RECORD = 16;
const MAX_USER_NETWORKS = 1500;
const MAX_IPS_PER_USER = 12;
const MAX_FPS_PER_USER = 8;

function isValidIpv4(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

function isValidIpv6(value: string): boolean {
  if (!value.includes(":") || value.length < 2 || value.length > 45) return false;
  return /^[0-9a-f:]+$/i.test(value);
}

export function normalizeIpAddress(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  let value = raw.trim();
  if (!value) return null;

  // Handle Forwarded: for="[2001:db8::1]:1234" or quotes
  if (value.startsWith('"') && value.endsWith('"')) {
    value = value.slice(1, -1).trim();
  }
  if (value.toLowerCase() === "unknown") return null;

  // Strip IPv6 brackets and optional port: [::1]:3000 -> ::1
  if (value.startsWith("[")) {
    const closeIdx = value.indexOf("]");
    if (closeIdx > 1) {
      value = value.slice(1, closeIdx);
    }
  } else {
    // Strip IPv4 :port (single colon, e.g. 203.0.113.5:43210)
    const firstColon = value.indexOf(":");
    const lastColon = value.lastIndexOf(":");
    if (firstColon !== -1 && firstColon === lastColon && value.includes(".")) {
      value = value.slice(0, firstColon);
    }
  }

  // Normalize IPv4-mapped IPv6 (::ffff:192.0.2.1 -> 192.0.2.1)
  if (value.toLowerCase().startsWith("::ffff:")) {
    const mapped = value.slice(7);
    if (isValidIpv4(mapped)) {
      return mapped;
    }
  }

  // Strip IPv6 zone ID if present (e.g., fe80::1%eth0)
  const zoneIdx = value.indexOf("%");
  if (zoneIdx !== -1) {
    value = value.slice(0, zoneIdx);
  }

  if (isValidIpv4(value)) return value;
  if (isValidIpv6(value)) return value.toLowerCase();
  return null;
}

function getHeaderValue(
  headers: Headers | Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  if (headers instanceof Headers) {
    return headers.get(name);
  }
  const lower = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() !== lower) continue;
    if (Array.isArray(val)) return val.join(",");
    return val ?? null;
  }
  return null;
}

export function extractClientIpFromHeaders(
  headers: Headers | Record<string, string | string[] | undefined>,
): string | null {
  const singleIpHeaders = [
    "cf-connecting-ip",
    "true-client-ip",
    "fastly-client-ip",
    "x-real-ip",
    "x-client-ip",
  ];

  for (const headerName of singleIpHeaders) {
    const candidate = normalizeIpAddress(getHeaderValue(headers, headerName));
    if (candidate) return candidate;
  }

  const forwardedFor = getHeaderValue(headers, "x-forwarded-for");
  if (forwardedFor) {
    for (const part of forwardedFor.split(",")) {
      const candidate = normalizeIpAddress(part);
      if (candidate) return candidate;
    }
  }

  const rfcForwarded = getHeaderValue(headers, "forwarded");
  if (rfcForwarded) {
    const match = /for=([^;,\s]+)/i.exec(rfcForwarded);
    if (match?.[1]) {
      const candidate = normalizeIpAddress(match[1]);
      if (candidate) return candidate;
    }
  }

  return null;
}

export function normalizeFingerprintHash(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!/^[a-f0-9_-]{16,128}$/.test(trimmed)) return null;
  return trimmed;
}

export function isBanShieldRecordActive(
  record: Pick<BanShieldRecord, "expiresAt">,
  nowMs = Date.now(),
): boolean {
  if (!record.expiresAt) return true; // Permanent ban
  const expiresMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresMs)) return true;
  return expiresMs > nowMs;
}

export function createEmptyBanShieldState(): BanShieldStoreState {
  return { records: [], userNetworks: {} };
}

function dedupePushCapped(list: string[], value: string | null | undefined, cap: number): string[] {
  if (!value) return list.slice(0, cap);
  const filtered = list.filter((item) => item !== value);
  return [value, ...filtered].slice(0, cap);
}

export function recordUserNetworkObservation(
  state: BanShieldStoreState,
  params: {
    discordId?: string | null;
    ip?: string | null;
    fingerprint?: string | null;
    nowIso?: string;
  },
): BanShieldStoreState {
  const discordId = params.discordId?.trim();
  if (!discordId || !/^\d{5,30}$/.test(discordId) || discordId === OWNER_DISCORD_ID) {
    return state;
  }

  const ip = normalizeIpAddress(params.ip);
  const fp = normalizeFingerprintHash(params.fingerprint);
  if (!ip && !fp) return state;

  const existing = state.userNetworks[discordId] ?? {
    ips: [],
    fingerprints: [],
    lastSeenAt: params.nowIso ?? new Date().toISOString(),
  };

  const nextIps = dedupePushCapped(existing.ips, ip, MAX_IPS_PER_USER);
  const nextFps = dedupePushCapped(existing.fingerprints, fp, MAX_FPS_PER_USER);

  const nextUserNetworks: Record<string, UserNetworkHistory> = {
    ...state.userNetworks,
    [discordId]: {
      ips: nextIps,
      fingerprints: nextFps,
      lastSeenAt: params.nowIso ?? new Date().toISOString(),
    },
  };

  // Prune oldest user network entries if oversized
  const keys = Object.keys(nextUserNetworks);
  if (keys.length > MAX_USER_NETWORKS) {
    keys.sort(
      (a, b) =>
        Date.parse(nextUserNetworks[b]?.lastSeenAt ?? "") -
        Date.parse(nextUserNetworks[a]?.lastSeenAt ?? ""),
    );
    for (const staleKey of keys.slice(MAX_USER_NETWORKS)) {
      delete nextUserNetworks[staleKey];
    }
  }

  return {
    ...state,
    userNetworks: nextUserNetworks,
  };
}

export function upsertBanShieldRecord(
  state: BanShieldStoreState,
  input: {
    id?: string;
    discordId?: string | null;
    username?: string | null;
    ips?: Array<string | null | undefined>;
    fingerprints?: Array<string | null | undefined>;
    reason: string;
    bannedBy: string;
    startedAt?: string;
    expiresAt?: string | null;
    durationLabel?: string | null;
  },
): { state: BanShieldStoreState; record: BanShieldRecord | null } {
  const discordId = input.discordId?.trim() || null;
  if (discordId === OWNER_DISCORD_ID) {
    return { state, record: null };
  }

  const knownUserNet = discordId ? state.userNetworks[discordId] : undefined;
  const incomingIps = (input.ips ?? [])
    .map((ip) => normalizeIpAddress(ip))
    .filter((v): v is string => Boolean(v));
  const incomingFps = (input.fingerprints ?? [])
    .map((fp) => normalizeFingerprintHash(fp))
    .filter((v): v is string => Boolean(v));

  const mergedIpsRaw = [...incomingIps, ...(knownUserNet?.ips ?? [])];
  const mergedFpsRaw = [...incomingFps, ...(knownUserNet?.fingerprints ?? [])];

  const nowIso = input.startedAt ?? new Date().toISOString();

  // Merge into existing active record for same discordId or overlapping IP/fingerprint
  const existingIndex = state.records.findIndex((rec) => {
    if (!isBanShieldRecordActive(rec)) return false;
    if (discordId && rec.discordId === discordId) return true;
    if (incomingIps.some((ip) => rec.ips.includes(ip))) return true;
    if (incomingFps.some((fp) => rec.fingerprints.includes(fp))) return true;
    return false;
  });

  const prev = existingIndex !== -1 ? state.records[existingIndex] : undefined;
  if (prev) {
    let ips = [...prev.ips];
    for (const ip of mergedIpsRaw) ips = dedupePushCapped(ips, ip, MAX_IPS_PER_RECORD);
    let fingerprints = [...prev.fingerprints];
    for (const fp of mergedFpsRaw)
      fingerprints = dedupePushCapped(fingerprints, fp, MAX_FPS_PER_RECORD);

    const updated: BanShieldRecord = {
      ...prev,
      discordId: discordId ?? prev.discordId,
      username: input.username ?? prev.username,
      ips,
      fingerprints,
      reason: input.reason || prev.reason,
      bannedBy: input.bannedBy || prev.bannedBy,
      startedAt: nowIso,
      expiresAt: input.expiresAt !== undefined ? input.expiresAt : prev.expiresAt,
      durationLabel: input.durationLabel !== undefined ? input.durationLabel : prev.durationLabel,
      lastSeenIp: ips[0] ?? prev.lastSeenIp,
    };

    const nextRecords = [...state.records];
    nextRecords[existingIndex] = updated;
    return { state: { ...state, records: nextRecords }, record: updated };
  }

  let ips: string[] = [];
  for (const ip of mergedIpsRaw) ips = dedupePushCapped(ips, ip, MAX_IPS_PER_RECORD);
  let fingerprints: string[] = [];
  for (const fp of mergedFpsRaw)
    fingerprints = dedupePushCapped(fingerprints, fp, MAX_FPS_PER_RECORD);

  // Do not store an empty orphan record with zero identifiers
  if (!discordId && ips.length === 0 && fingerprints.length === 0) {
    return { state, record: null };
  }

  const record: BanShieldRecord = {
    id: input.id ?? `ban_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    discordId,
    username: input.username ?? null,
    ips,
    fingerprints,
    reason: input.reason || "Suspension de sécurité",
    bannedBy: input.bannedBy || "Modération Nocturia",
    startedAt: nowIso,
    expiresAt: input.expiresAt ?? null,
    durationLabel: input.durationLabel ?? null,
    evasionCount: 0,
    lastEvasionAt: null,
    lastSeenIp: ips[0] ?? null,
  };

  const activeRecords = state.records
    .filter((rec) => isBanShieldRecordActive(rec))
    .slice(0, MAX_RECORDS - 1);

  return {
    state: {
      ...state,
      records: [record, ...activeRecords],
    },
    record,
  };
}

export function evaluateBanShieldMatch(
  state: BanShieldStoreState,
  query: {
    ip?: string | null;
    fingerprint?: string | null;
    discordId?: string | null;
    banRecordId?: string | null;
    isOwnerOrFounder?: boolean;
  },
  nowMs = Date.now(),
): {
  matched: boolean;
  record: BanShieldRecord | null;
  evasionDetected: boolean;
  evasionReasons: BanEvasionReason[];
  state: BanShieldStoreState;
} {
  if (query.isOwnerOrFounder || query.discordId === OWNER_DISCORD_ID) {
    return {
      matched: false,
      record: null,
      evasionDetected: false,
      evasionReasons: [],
      state,
    };
  }

  const ip = normalizeIpAddress(query.ip);
  const fp = normalizeFingerprintHash(query.fingerprint);
  const discordId = query.discordId?.trim() || null;
  const banRecordId = query.banRecordId?.trim() || null;

  const activeRecords = state.records.filter((rec) => isBanShieldRecordActive(rec, nowMs));
  const matchIdx = activeRecords.findIndex((rec) => {
    if (banRecordId && rec.id === banRecordId) return true;
    if (discordId && rec.discordId === discordId) return true;
    if (ip && rec.ips.includes(ip)) return true;
    if (fp && rec.fingerprints.includes(fp)) return true;
    return false;
  });

  if (matchIdx === -1) {
    if (activeRecords.length !== state.records.length) {
      return {
        matched: false,
        record: null,
        evasionDetected: false,
        evasionReasons: [],
        state: { ...state, records: activeRecords },
      };
    }
    return {
      matched: false,
      record: null,
      evasionDetected: false,
      evasionReasons: [],
      state,
    };
  }

  const matchedRecord = activeRecords[matchIdx];
  if (!matchedRecord) {
    return {
      matched: false,
      record: null,
      evasionDetected: false,
      evasionReasons: [],
      state,
    };
  }
  const evasionReasons: BanEvasionReason[] = [];
  let updatedIps = matchedRecord.ips;
  let updatedFps = matchedRecord.fingerprints;
  let changed = activeRecords.length !== state.records.length;

  // Switched to VPN or new IP while identified via device fingerprint, cookie, or Discord ID
  if (ip && !matchedRecord.ips.includes(ip)) {
    evasionReasons.push("vpn_ip_change");
    updatedIps = dedupePushCapped(updatedIps, ip, MAX_IPS_PER_RECORD);
    changed = true;
  }

  // Switched browser/incognito or new device hash while matching IP/cookie/account
  if (fp && !matchedRecord.fingerprints.includes(fp)) {
    evasionReasons.push("new_device_on_banned_ip");
    updatedFps = dedupePushCapped(updatedFps, fp, MAX_FPS_PER_RECORD);
    changed = true;
  }

  // Attempted login with a different account from a banned IP/device
  if (discordId && matchedRecord.discordId && matchedRecord.discordId !== discordId) {
    evasionReasons.push("new_account_on_banned_device");
    changed = true;
  }

  // Cookie was cleared (local data wiped), recovered via fingerprint or IP
  if (!banRecordId && (fp || ip) && !evasionReasons.includes("vpn_ip_change")) {
    const matchedViaDeviceOrIp =
      (fp && matchedRecord.fingerprints.includes(fp)) || (ip && matchedRecord.ips.includes(ip));
    if (matchedViaDeviceOrIp && !discordId) {
      evasionReasons.push("ban_cookie_recovery");
    }
  }

  const hasNetworkEvasion =
    evasionReasons.includes("vpn_ip_change") ||
    evasionReasons.includes("new_device_on_banned_ip") ||
    evasionReasons.includes("new_account_on_banned_device");

  const updatedRecord: BanShieldRecord = hasNetworkEvasion
    ? {
        ...matchedRecord,
        ips: updatedIps,
        fingerprints: updatedFps,
        evasionCount: matchedRecord.evasionCount + 1,
        lastEvasionAt: new Date(nowMs).toISOString(),
        lastSeenIp: ip ?? matchedRecord.lastSeenIp,
      }
    : matchedRecord;

  const nextRecords = [...activeRecords];
  nextRecords[matchIdx] = updatedRecord;

  return {
    matched: true,
    record: updatedRecord,
    evasionDetected: evasionReasons.length > 0,
    evasionReasons,
    state: changed ? { ...state, records: nextRecords } : state,
  };
}

export function removeBanShieldRecords(
  state: BanShieldStoreState,
  criteria: {
    recordId?: string | null;
    discordId?: string | null;
    ip?: string | null;
    ips?: Array<string | null | undefined>;
    fingerprints?: Array<string | null | undefined>;
  },
): { state: BanShieldStoreState; removedCount: number; removedRecords: BanShieldRecord[] } {
  const normalizedIp = normalizeIpAddress(criteria.ip);
  const recordId = criteria.recordId?.trim() || null;
  const discordId = criteria.discordId?.trim() || null;

  const knownUserIps = new Set<string>();
  const knownUserFps = new Set<string>();

  for (const extraIp of criteria.ips ?? []) {
    const clean = normalizeIpAddress(extraIp);
    if (clean) knownUserIps.add(clean);
  }
  for (const extraFp of criteria.fingerprints ?? []) {
    const clean = normalizeFingerprintHash(extraFp);
    if (clean) knownUserFps.add(clean);
  }

  if (discordId) {
    const history = state.userNetworks[discordId];
    for (const hip of history?.ips ?? []) knownUserIps.add(hip);
    for (const hfp of history?.fingerprints ?? []) knownUserFps.add(hfp);
    for (const rec of state.records) {
      if (rec.discordId === discordId) {
        for (const rip of rec.ips) knownUserIps.add(rip);
        for (const rfp of rec.fingerprints) knownUserFps.add(rfp);
      }
    }
  }

  const kept: BanShieldRecord[] = [];
  const removedRecords: BanShieldRecord[] = [];

  for (const rec of state.records) {
    const matchesRecordId = Boolean(recordId && rec.id === recordId);
    const matchesDiscord = Boolean(discordId && rec.discordId === discordId);
    const matchesIp = Boolean(normalizedIp && rec.ips.includes(normalizedIp));
    const matchesOrphanUserNetwork =
      Boolean(discordId) &&
      rec.discordId === null &&
      (rec.ips.some((rip) => knownUserIps.has(rip)) ||
        rec.fingerprints.some((rfp) => knownUserFps.has(rfp)));

    if (matchesRecordId || matchesDiscord || matchesIp || matchesOrphanUserNetwork) {
      removedRecords.push(rec);
    } else {
      kept.push(rec);
    }
  }

  if (removedRecords.length === 0) {
    return { state, removedCount: 0, removedRecords: [] };
  }
  return {
    state: { ...state, records: kept },
    removedCount: removedRecords.length,
    removedRecords,
  };
}

export function hydrateBanShieldState(raw: unknown): BanShieldStoreState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createEmptyBanShieldState();
  }
  const obj = raw as Record<string, unknown>;
  const records: BanShieldRecord[] = [];
  if (Array.isArray(obj["records"])) {
    for (const item of obj["records"]) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const rawId = r["id"];
      const id = typeof rawId === "string" && rawId.trim() ? rawId.trim() : null;
      if (!id) continue;
      const ips = Array.isArray(r["ips"])
        ? r["ips"]
            .map((v) => normalizeIpAddress(typeof v === "string" ? v : null))
            .filter((v): v is string => Boolean(v))
            .slice(0, MAX_IPS_PER_RECORD)
        : [];
      const fingerprints = Array.isArray(r["fingerprints"])
        ? r["fingerprints"]
            .map((v) => normalizeFingerprintHash(v))
            .filter((v): v is string => Boolean(v))
            .slice(0, MAX_FPS_PER_RECORD)
        : [];
      const rawDiscordId = r["discordId"];
      const rawEvasionCount = r["evasionCount"];
      const record: BanShieldRecord = {
        id,
        discordId:
          typeof rawDiscordId === "string" && rawDiscordId.trim() ? rawDiscordId.trim() : null,
        username: typeof r["username"] === "string" ? r["username"] : null,
        ips,
        fingerprints,
        reason: typeof r["reason"] === "string" ? r["reason"] : "Suspension active",
        bannedBy: typeof r["bannedBy"] === "string" ? r["bannedBy"] : "Modération",
        startedAt: typeof r["startedAt"] === "string" ? r["startedAt"] : new Date().toISOString(),
        expiresAt: typeof r["expiresAt"] === "string" ? r["expiresAt"] : null,
        durationLabel: typeof r["durationLabel"] === "string" ? r["durationLabel"] : null,
        evasionCount:
          typeof rawEvasionCount === "number" && Number.isFinite(rawEvasionCount)
            ? Math.max(0, Math.round(rawEvasionCount))
            : 0,
        lastEvasionAt: typeof r["lastEvasionAt"] === "string" ? r["lastEvasionAt"] : null,
        lastSeenIp: normalizeIpAddress(
          typeof r["lastSeenIp"] === "string" ? r["lastSeenIp"] : null,
        ),
      };
      if (record.discordId !== OWNER_DISCORD_ID && isBanShieldRecordActive(record)) {
        records.push(record);
      }
    }
  }

  const userNetworks: Record<string, UserNetworkHistory> = {};
  const rawUserNetworks = obj["userNetworks"];
  if (rawUserNetworks && typeof rawUserNetworks === "object" && !Array.isArray(rawUserNetworks)) {
    for (const [uid, val] of Object.entries(rawUserNetworks as Record<string, unknown>)) {
      if (!/^\d{5,30}$/.test(uid) || uid === OWNER_DISCORD_ID) continue;
      if (!val || typeof val !== "object") continue;
      const entry = val as Record<string, unknown>;
      const ips = Array.isArray(entry["ips"])
        ? entry["ips"]
            .map((v) => normalizeIpAddress(typeof v === "string" ? v : null))
            .filter((v): v is string => Boolean(v))
            .slice(0, MAX_IPS_PER_USER)
        : [];
      const fingerprints = Array.isArray(entry["fingerprints"])
        ? entry["fingerprints"]
            .map((v) => normalizeFingerprintHash(v))
            .filter((v): v is string => Boolean(v))
            .slice(0, MAX_FPS_PER_USER)
        : [];
      if (ips.length || fingerprints.length) {
        userNetworks[uid] = {
          ips,
          fingerprints,
          lastSeenAt:
            typeof entry["lastSeenAt"] === "string"
              ? entry["lastSeenAt"]
              : new Date().toISOString(),
        };
      }
    }
  }

  return {
    records: records.slice(0, MAX_RECORDS),
    userNetworks,
  };
}
