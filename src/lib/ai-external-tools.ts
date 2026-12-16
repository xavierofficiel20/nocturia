/**
 * Nocturia IA — Outils externes polyvalents (hors catalogue animé).
 *
 * Toutes les requêtes réseau passent par des API publiques fiables sans clé secrète,
 * avec validation SSRF stricte sur toute URL dynamique et timeouts bornés.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { stripHtmlToPlainText, validatePublicImageUrl } from "./nocturia-tools";

const EXTERNAL_TIMEOUT_MS = 8_500;
const USER_AGENT = "Nocturia/2.0 (Assistant polyvalent)";

export interface ExternalSourceItem {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

/* ---------------------------------------------------------------- SSRF & Lecture Web */

const MAX_WEB_BYTES = 260_000;

function isPrivateOrReservedIp(ip: string): boolean {
  const lower = ip.trim().toLowerCase();
  const mappedV4 = lower.startsWith("::ffff:") ? lower.slice(7) : null;
  const target = mappedV4 && isIP(mappedV4) === 4 ? mappedV4 : lower;

  if (isIP(target) === 4) {
    const parts = target.split(".").map(Number);
    const a = parts[0] ?? 0;
    const b = parts[1] ?? 0;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (isIP(target) === 6) {
    if (target === "::" || target === "::1") return true;
    if (target.startsWith("fc") || target.startsWith("fd")) return true; // ULA
    if (/^fe[89ab]/.test(target)) return true; // link-local
    if (target.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

async function assertPublicDnsTarget(urlString: string): Promise<void> {
  const host = new URL(urlString).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Adresse IP privée ou réservée bloquée (protection SSRF).");
    }
    return;
  }
  const records = await lookup(host, { all: true, verbatim: true }).catch(() => null);
  if (!records || records.length === 0) {
    throw new Error("Résolution DNS impossible pour cette adresse.");
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(
        "Cette adresse pointe vers un réseau interne non autorisé (protection SSRF).",
      );
    }
  }
}

export function validatePublicHttpUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  return validatePublicImageUrl(raw);
}

function extractHtmlTitle(html: string): string | null {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match?.[1]) return null;
  return stripHtmlToPlainText(match[1]).slice(0, 140) || null;
}

function extractReadableText(rawBody: string, contentType: string): string {
  if (contentType.includes("application/json")) {
    try {
      return JSON.stringify(JSON.parse(rawBody), null, 2).slice(0, 1_800);
    } catch {
      return rawBody.slice(0, 1_800);
    }
  }
  const withoutScripts = rawBody
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");
  return stripHtmlToPlainText(withoutScripts).slice(0, 1_800);
}

/**
 * Lit une page web ou un JSON public en validant chaque redirection (protection SSRF).
 */
export async function fetchPublicWebpage(rawUrl: string): Promise<{
  url: string;
  title: string;
  contentType: string;
  excerpt: string;
}> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 4; hop += 1) {
    const check = validatePublicHttpUrl(currentUrl);
    if (!check.ok) throw new Error(check.error);
    currentUrl = check.url;
    await assertPublicDnsTarget(currentUrl);

    const response = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/json,text/plain;q=0.9",
      },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Redirection HTTP ${response.status} sans cible`);
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`La page a répondu ${response.status}`);
    }

    const contentType = (response.headers.get("content-type") ?? "text/plain").toLowerCase();
    if (
      !contentType.includes("text/") &&
      !contentType.includes("json") &&
      !contentType.includes("xml") &&
      !contentType.includes("xhtml")
    ) {
      throw new Error(`Type de contenu non textuel (${contentType.split(";")[0]})`);
    }

    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const remaining = MAX_WEB_BYTES - totalBytes;
          if (remaining <= 0) {
            await reader.cancel().catch(() => undefined);
            break;
          }
          chunks.push(value.byteLength > remaining ? value.slice(0, remaining) : value);
          totalBytes += value.byteLength;
        }
      }
    }

    const merged = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const bodyText = new TextDecoder("utf-8", { fatal: false }).decode(merged);
    const title = extractHtmlTitle(bodyText) ?? new URL(currentUrl).hostname;
    const excerpt = extractReadableText(bodyText, contentType);

    return {
      url: currentUrl,
      title,
      contentType: contentType.split(";")[0] ?? "text/plain",
      excerpt: excerpt || "Page vide ou contenu non extractible.",
    };
  }

  throw new Error("Trop de redirections HTTP.");
}

/* ---------------------------------------------------------------- Météo (Open-Meteo) */

const WMO_LABELS_FR: Record<number, string> = {
  0: "Ciel dégagé",
  1: "Principalement dégagé",
  2: "Partiellement nuageux",
  3: "Couvert",
  45: "Brouillard",
  48: "Brouillard givrant",
  51: "Bruine légère",
  53: "Bruine modérée",
  55: "Bruine dense",
  61: "Pluie faible",
  63: "Pluie modérée",
  65: "Forte pluie",
  71: "Neige faible",
  73: "Neige modérée",
  75: "Forte neige",
  80: "Averses faibles",
  81: "Averses modérées",
  82: "Averses violentes",
  95: "Orage",
  96: "Orage avec grêle",
  99: "Orage violent avec grêle",
};

export async function getWeatherForCity(city: string, days = 4) {
  const cleanCity = city.trim().slice(0, 80);
  if (!cleanCity) throw new Error("Précise une ville pour la météo.");
  const forecastDays = Math.max(1, Math.min(7, Math.floor(days) || 4));

  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=fr&format=json`,
    { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
  );
  if (!geoRes.ok) throw new Error(`Géocodage météo indisponible (${geoRes.status})`);
  const geoData = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }>;
  };
  const place = geoData.results?.[0];
  if (!place) throw new Error(`Ville introuvable : "${cleanCity}"`);

  const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
  weatherUrl.searchParams.set("latitude", String(place.latitude));
  weatherUrl.searchParams.set("longitude", String(place.longitude));
  weatherUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
  );
  weatherUrl.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  );
  weatherUrl.searchParams.set("timezone", place.timezone ?? "auto");
  weatherUrl.searchParams.set("forecast_days", String(forecastDays));

  const wRes = await fetch(weatherUrl.toString(), {
    signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
  });
  if (!wRes.ok) throw new Error(`Prévisions météo indisponibles (${wRes.status})`);
  const wData = (await wRes.json()) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };

  const currentCode = wData.current?.weather_code ?? 0;
  const dailyTimes = wData.daily?.time ?? [];
  const forecast = dailyTimes.map((date, idx) => ({
    date,
    condition: WMO_LABELS_FR[wData.daily?.weather_code?.[idx] ?? 0] ?? "Variable",
    minC: wData.daily?.temperature_2m_min?.[idx] ?? null,
    maxC: wData.daily?.temperature_2m_max?.[idx] ?? null,
    rainChancePct: wData.daily?.precipitation_probability_max?.[idx] ?? null,
  }));

  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    current: {
      temperatureC: wData.current?.temperature_2m ?? null,
      feelsLikeC: wData.current?.apparent_temperature ?? null,
      humidityPct: wData.current?.relative_humidity_2m ?? null,
      windKmh: wData.current?.wind_speed_10m ?? null,
      precipitationMm: wData.current?.precipitation ?? 0,
      condition: WMO_LABELS_FR[currentCode] ?? "Variable",
    },
    forecast,
    sourceUrl: `https://open-meteo.com/en/docs`,
  };
}

/* ---------------------------------------------------------------- Devises & Crypto */

const CRYPTO_COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  TON: "the-open-network",
};

const CURRENCY_ALIASES: Record<string, string> = {
  EURO: "EUR",
  EUROS: "EUR",
  "€": "EUR",
  DOLLAR: "USD",
  DOLLARS: "USD",
  $: "USD",
  YEN: "JPY",
  YENS: "JPY",
  "¥": "JPY",
  LIVRE: "GBP",
  POUND: "GBP",
  "£": "GBP",
  BITCOIN: "BTC",
  ETHEREUM: "ETH",
  SOLANA: "SOL",
};

function normalizeCurrencyCode(raw: string): string {
  const clean = raw.trim().toUpperCase();
  return CURRENCY_ALIASES[clean] ?? clean.replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export async function convertCurrencyAmount(amount: number, fromRaw: string, toRaw: string) {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 1;
  const from = normalizeCurrencyCode(fromRaw);
  const to = normalizeCurrencyCode(toRaw);
  if (!from || !to) throw new Error("Codes de devise invalides (ex: EUR, USD, JPY, BTC).");

  if (from === to) {
    return { amount: safeAmount, from, to, converted: safeAmount, rate: 1, date: "instantané" };
  }

  const fromCrypto = CRYPTO_COINGECKO_IDS[from];
  const toCrypto = CRYPTO_COINGECKO_IDS[to];
  if (fromCrypto || toCrypto) {
    if (fromCrypto && !toCrypto) {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${fromCrypto}&vs_currencies=${to.toLowerCase()}`,
        { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
      );
      if (!res.ok) throw new Error(`Cours crypto indisponible (${res.status})`);
      const data = (await res.json()) as Record<string, Record<string, number>>;
      const unitRate = data[fromCrypto]?.[to.toLowerCase()];
      if (typeof unitRate !== "number") throw new Error(`Paire ${from}/${to} indisponible.`);
      return {
        amount: safeAmount,
        from,
        to,
        rate: unitRate,
        converted: Math.round(safeAmount * unitRate * 100) / 100,
        source: "CoinGecko",
      };
    }
    if (!fromCrypto && toCrypto) {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${toCrypto}&vs_currencies=${from.toLowerCase()}`,
        { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
      );
      if (!res.ok) throw new Error(`Cours crypto indisponible (${res.status})`);
      const data = (await res.json()) as Record<string, Record<string, number>>;
      const fiatPerCoin = data[toCrypto]?.[from.toLowerCase()];
      if (typeof fiatPerCoin !== "number" || fiatPerCoin <= 0) {
        throw new Error(`Paire ${from}/${to} indisponible.`);
      }
      const rate = 1 / fiatPerCoin;
      return {
        amount: safeAmount,
        from,
        to,
        rate,
        converted: Number((safeAmount * rate).toPrecision(6)),
        source: "CoinGecko",
      };
    }
  }

  // Devises classiques via Frankfurter (BCE) puis repli open.er-api
  const frankUrl = `https://api.frankfurter.app/latest?amount=${safeAmount}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const frankRes = await fetch(frankUrl, { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) });
  if (frankRes.ok) {
    const data = (await frankRes.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };
    const converted = data.rates?.[to];
    if (typeof converted === "number") {
      return {
        amount: safeAmount,
        from,
        to,
        converted,
        rate: Number((converted / safeAmount).toFixed(6)),
        date: data.date ?? null,
        source: "Banque Centrale Européenne (Frankfurter)",
      };
    }
  }

  const erRes = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`, {
    signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
  });
  if (!erRes.ok) throw new Error(`Conversion ${from} -> ${to} indisponible.`);
  const erData = (await erRes.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  const rate = erData.rates?.[to];
  if (typeof rate !== "number") throw new Error(`Devise inconnue : ${to}`);
  return {
    amount: safeAmount,
    from,
    to,
    rate,
    converted: Math.round(safeAmount * rate * 10_000) / 10_000,
    date: erData.time_last_update_utc ?? null,
    source: "ExchangeRate-API",
  };
}

/* ---------------------------------------------------------------- Maths & Unités (100% sûr, sans eval) */

type MathToken =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: string }
  | { type: "paren"; value: "(" | ")" }
  | { type: "comma" };

function tokenizeMath(expr: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  const normalized = expr
    .replace(/,/g, ".")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-");

  while (i < normalized.length) {
    const ch = normalized[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d|\./.test(ch)) {
      let numStr = "";
      while (i < normalized.length && /[\d._eE]/.test(normalized[i]!)) {
        const cur = normalized[i]!;
        if (
          (cur === "e" || cur === "E") &&
          (normalized[i + 1] === "+" || normalized[i + 1] === "-")
        ) {
          numStr += cur + normalized[i + 1]!;
          i += 2;
          continue;
        }
        numStr += cur;
        i += 1;
      }
      const val = Number(numStr.replace(/_/g, ""));
      if (!Number.isFinite(val)) throw new Error(`Nombre invalide : ${numStr}`);
      tokens.push({ type: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = "";
      while (i < normalized.length && /[a-zA-Z0-9_]/.test(normalized[i]!)) {
        id += normalized[i]!;
        i += 1;
      }
      tokens.push({ type: "id", value: id.toLowerCase() });
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i += 1;
      continue;
    }
    if (ch === ";") {
      tokens.push({ type: "comma" });
      i += 1;
      continue;
    }
    throw new Error(`Caractère non supporté dans le calcul : "${ch}"`);
  }
  return tokens;
}

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const MATH_FUNCS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  exp: (x) => Math.exp(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  pow: (a, b) => Math.pow(a, b),
};

export function evaluateMathExpression(expression: string): number {
  const clean = expression.trim();
  if (!clean || clean.length > 250) {
    throw new Error("Expression mathématique vide ou trop longue.");
  }
  const tokens = tokenizeMath(clean);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];
  const isOp = (...ops: string[]) => {
    const t = peek();
    return t?.type === "op" && ops.includes(t.value);
  };
  const isParen = (p: "(" | ")") => {
    const t = peek();
    return t?.type === "paren" && t.value === p;
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (isOp("+", "-")) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (isOp("*", "/", "%")) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parsePower();
      if (op === "/") {
        if (right === 0) throw new Error("Division par zéro impossible.");
        left /= right;
      } else if (op === "%") {
        left %= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (isOp("^")) {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (isOp("+", "-")) {
      const op = (consume() as { type: "op"; value: string }).value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const token = peek();
    if (!token) throw new Error("Expression incomplète.");
    if (token.type === "num") {
      consume();
      return token.value;
    }
    if (token.type === "paren" && token.value === "(") {
      consume();
      const value = parseExpression();
      const close = consume();
      if (!close || close.type !== "paren" || close.value !== ")") {
        throw new Error("Parenthèse fermante manquante.");
      }
      return value;
    }
    if (token.type === "id") {
      consume();
      if (isParen("(")) {
        const fn = MATH_FUNCS[token.value];
        if (!fn) throw new Error(`Fonction mathématique inconnue : ${token.value}`);
        consume();
        const args: number[] = [];
        if (!isParen(")")) {
          args.push(parseExpression());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseExpression());
          }
        }
        const close = consume();
        if (!close || close.type !== "paren" || close.value !== ")") {
          throw new Error(`Parenthèse fermante manquante pour ${token.value}()`);
        }
        return fn(...args);
      }
      const constant = MATH_CONSTANTS[token.value];
      if (constant !== undefined) return constant;
      throw new Error(`Symbole inconnu : ${token.value}`);
    }
    throw new Error("Syntaxe mathématique invalide.");
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error("Fin d'expression inattendue.");
  if (!Number.isFinite(result)) throw new Error("Résultat non fini.");
  return Number(result.toPrecision(12));
}

const UNIT_FACTORS: Record<string, { group: string; toBase: number }> = {
  mm: { group: "length", toBase: 0.001 },
  cm: { group: "length", toBase: 0.01 },
  m: { group: "length", toBase: 1 },
  km: { group: "length", toBase: 1000 },
  in: { group: "length", toBase: 0.0254 },
  ft: { group: "length", toBase: 0.3048 },
  yd: { group: "length", toBase: 0.9144 },
  mi: { group: "length", toBase: 1609.344 },
  mg: { group: "mass", toBase: 0.001 },
  g: { group: "mass", toBase: 1 },
  kg: { group: "mass", toBase: 1000 },
  t: { group: "mass", toBase: 1_000_000 },
  oz: { group: "mass", toBase: 28.349523125 },
  lb: { group: "mass", toBase: 453.59237 },
  ml: { group: "volume", toBase: 0.001 },
  cl: { group: "volume", toBase: 0.01 },
  l: { group: "volume", toBase: 1 },
  gal: { group: "volume", toBase: 3.785411784 },
  b: { group: "data", toBase: 1 },
  kb: { group: "data", toBase: 1_000 },
  mb: { group: "data", toBase: 1_000_000 },
  gb: { group: "data", toBase: 1_000_000_000 },
  tb: { group: "data", toBase: 1_000_000_000_000 },
  kib: { group: "data", toBase: 1024 },
  mib: { group: "data", toBase: 1024 ** 2 },
  gib: { group: "data", toBase: 1024 ** 3 },
  ms: { group: "speed", toBase: 1 },
  kmh: { group: "speed", toBase: 1 / 3.6 },
  mph: { group: "speed", toBase: 0.44704 },
  s: { group: "time", toBase: 1 },
  min: { group: "time", toBase: 60 },
  h: { group: "time", toBase: 3600 },
  d: { group: "time", toBase: 86400 },
};

export function convertUnitValue(value: number, fromRaw: string, toRaw: string): number {
  const from = fromRaw.trim().toLowerCase().replace(/^°/, "");
  const to = toRaw.trim().toLowerCase().replace(/^°/, "");
  if (!Number.isFinite(value)) throw new Error("Valeur numérique invalide.");

  if ((from === "c" || from === "f" || from === "k") && (to === "c" || to === "f" || to === "k")) {
    let celsius = value;
    if (from === "f") celsius = (value - 32) * (5 / 9);
    else if (from === "k") celsius = value - 273.15;

    let out = celsius;
    if (to === "f") out = celsius * (9 / 5) + 32;
    else if (to === "k") out = celsius + 273.15;
    return Number(out.toPrecision(8));
  }

  const fSpec = UNIT_FACTORS[from];
  const tSpec = UNIT_FACTORS[to];
  if (!fSpec || !tSpec) {
    throw new Error(`Unité non reconnue (${from} -> ${to}).`);
  }
  if (fSpec.group !== tSpec.group) {
    throw new Error(
      `Impossible de convertir ${from} (${fSpec.group}) vers ${to} (${tSpec.group}).`,
    );
  }
  return Number(((value * fSpec.toBase) / tSpec.toBase).toPrecision(10));
}

/* ---------------------------------------------------------------- Date & Fuseaux horaires */

const TIMEZONE_ALIASES: Record<string, string> = {
  paris: "Europe/Paris",
  france: "Europe/Paris",
  lyon: "Europe/Paris",
  bruxelles: "Europe/Brussels",
  genève: "Europe/Zurich",
  geneve: "Europe/Zurich",
  suisse: "Europe/Zurich",
  londres: "Europe/London",
  london: "Europe/London",
  tokyo: "Asia/Tokyo",
  japon: "Asia/Tokyo",
  seoul: "Asia/Seoul",
  séoul: "Asia/Seoul",
  "new york": "America/New_York",
  nyc: "America/New_York",
  losangeles: "America/Los_Angeles",
  "los angeles": "America/Los_Angeles",
  montreal: "America/Toronto",
  montréal: "America/Toronto",
  quebec: "America/Toronto",
  québec: "America/Toronto",
  dubai: "Asia/Dubai",
  dubaï: "Asia/Dubai",
  sydney: "Australia/Sydney",
  utc: "UTC",
};

function resolveTimezone(raw?: string): string {
  if (!raw || !raw.trim()) return "Europe/Paris";
  const cleaned = raw.trim();
  const alias = TIMEZONE_ALIASES[cleaned.toLowerCase()];
  const candidate = alias ?? cleaned;
  // Vérifie que le fuseau IANA est accepté par Intl
  new Intl.DateTimeFormat("fr-FR", { timeZone: candidate }).format(new Date());
  return candidate;
}

export function getDatetimeSnapshot(timezone?: string, targetTimezone?: string) {
  const now = new Date();
  const tz = resolveTimezone(timezone);
  const formatInZone = (zone: string) => ({
    timezone: zone,
    formatted: new Intl.DateTimeFormat("fr-FR", {
      timeZone: zone,
      dateStyle: "full",
      timeStyle: "medium",
    }).format(now),
    isoLocal: new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(now),
  });

  const primary = formatInZone(tz);
  const secondary = targetTimezone ? formatInZone(resolveTimezone(targetTimezone)) : null;
  return {
    utcIso: now.toISOString(),
    primary,
    ...(secondary ? { comparison: secondary } : {}),
  };
}

/* ---------------------------------------------------------------- Wikipédia & Livres & Pays */

export async function searchWikipediaArticle(query: string, lang: "fr" | "en" = "fr") {
  const clean = query.trim().slice(0, 120);
  if (!clean) throw new Error("Précise un sujet à rechercher sur Wikipédia.");

  const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(clean)}&limit=3&namespace=0&format=json`;
  const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) });
  if (!searchRes.ok) throw new Error(`Wikipédia a répondu ${searchRes.status}`);
  const open = (await searchRes.json()) as [string, string[], string[], string[]];
  const titles = open[1] ?? [];
  if (titles.length === 0) {
    if (lang === "fr") return searchWikipediaArticle(clean, "en");
    return { found: false, query: clean, articles: [] };
  }

  const summaries = await Promise.all(
    titles.slice(0, 2).map(async (title) => {
      const sumRes = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
      );
      if (!sumRes.ok) return null;
      const payload = (await sumRes.json()) as {
        title?: string;
        description?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      return {
        title: payload.title ?? title,
        description: payload.description ?? null,
        extract: stripHtmlToPlainText(payload.extract ?? "").slice(0, 900),
        url:
          payload.content_urls?.desktop?.page ??
          `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
        lang,
      };
    }),
  );

  const articles = summaries.filter((a): a is NonNullable<typeof a> => Boolean(a && a.extract));
  return { found: articles.length > 0, query: clean, articles };
}

export async function searchGitHubRepos(query: string, language?: string, limit = 5) {
  const clean = query.trim().slice(0, 120);
  if (!clean) throw new Error("Précise des mots-clés pour chercher sur GitHub.");
  const q = language?.trim() ? `${clean} language:${language.trim().slice(0, 30)}` : clean;
  const perPage = Math.max(1, Math.min(8, Math.floor(limit) || 5));

  const res = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${perPage}`,
    {
      headers: { accept: "application/vnd.github+json", "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    },
  );
  if (!res.ok) throw new Error(`GitHub API a répondu ${res.status}`);
  const data = (await res.json()) as {
    items?: Array<{
      full_name: string;
      html_url: string;
      description: string | null;
      stargazers_count: number;
      forks_count: number;
      language: string | null;
      updated_at: string;
      license?: { spdx_id?: string | null } | null;
    }>;
  };

  return (data.items ?? []).map((repo) => ({
    name: repo.full_name,
    url: repo.html_url,
    description: repo.description?.slice(0, 180) ?? null,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    language: repo.language,
    license: repo.license?.spdx_id ?? null,
    updatedAt: repo.updated_at.slice(0, 10),
  }));
}

export async function getTechOrWorldNews(topic: "tech" | "space" | "world" = "tech", limit = 6) {
  const safeLimit = Math.max(1, Math.min(8, Math.floor(limit) || 6));

  if (topic === "space") {
    const res = await fetch(`https://api.spaceflightnewsapi.net/v4/articles/?limit=${safeLimit}`, {
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Actualités spatiales indisponibles (${res.status})`);
    const data = (await res.json()) as {
      results?: Array<{
        title: string;
        url: string;
        news_site: string;
        summary: string;
        published_at: string;
      }>;
    };
    return (data.results ?? []).map((a) => ({
      title: a.title,
      url: a.url,
      source: a.news_site,
      summary: stripHtmlToPlainText(a.summary).slice(0, 180),
      publishedAt: a.published_at.slice(0, 10),
    }));
  }

  if (topic === "world") {
    const res = await fetch("https://www.france24.com/fr/rss", {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
    if (res.ok) {
      const xml = await res.text();
      const items: Array<{
        title: string;
        url: string;
        source: string;
        summary: string;
        publishedAt: string;
      }> = [];
      const itemRe = /<item>([\s\S]*?)<\/item>/gi;
      let match: RegExpExecArray | null;
      while ((match = itemRe.exec(xml)) !== null && items.length < safeLimit) {
        const block = match[1] ?? "";
        const pick = (tag: string) => {
          const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(block);
          return m?.[1] ? stripHtmlToPlainText(m[1]) : "";
        };
        const title = pick("title");
        const link = pick("link");
        if (title && link.startsWith("http")) {
          items.push({
            title,
            url: link,
            source: "France 24",
            summary: pick("description").slice(0, 180),
            publishedAt: pick("pubDate").slice(0, 22),
          });
        }
      }
      if (items.length > 0) return items;
    }
  }

  // Tech : Hacker News Top Stories
  const idsRes = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json", {
    signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
  });
  if (!idsRes.ok) throw new Error(`Actualités tech indisponibles (${idsRes.status})`);
  const ids = ((await idsRes.json()) as number[]).slice(0, safeLimit + 2);
  const stories = await Promise.all(
    ids.map(async (id) => {
      const itemRes = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
        signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
      });
      if (!itemRes.ok) return null;
      return (await itemRes.json()) as {
        id: number;
        title?: string;
        url?: string;
        score?: number;
        descendants?: number;
      };
    }),
  );

  return stories
    .filter((s): s is NonNullable<typeof s> => Boolean(s && s.title))
    .slice(0, safeLimit)
    .map((s) => ({
      title: s.title!,
      url: s.url ?? `https://news.ycombinator.com/item?id=${s.id}`,
      source: "Hacker News",
      summary: `${s.score ?? 0} points · ${s.descendants ?? 0} commentaires`,
      publishedAt: new Date().toISOString().slice(0, 10),
    }));
}

export async function searchBooksOpenLibrary(query: string, limit = 5) {
  const clean = query.trim().slice(0, 120);
  if (!clean) throw new Error("Précise un titre de livre ou un auteur.");
  const safeLimit = Math.max(1, Math.min(8, Math.floor(limit) || 5));

  const res = await fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=${safeLimit}&fields=title,author_name,first_publish_year,number_of_pages_median,key,subject`,
    { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
  );
  if (!res.ok) throw new Error(`OpenLibrary indisponible (${res.status})`);
  const data = (await res.json()) as {
    docs?: Array<{
      title?: string;
      author_name?: string[];
      first_publish_year?: number;
      number_of_pages_median?: number;
      key?: string;
      subject?: string[];
    }>;
  };

  return (data.docs ?? []).map((b) => ({
    title: b.title ?? "Sans titre",
    authors: (b.author_name ?? []).slice(0, 2),
    year: b.first_publish_year ?? null,
    pages: b.number_of_pages_median ?? null,
    subjects: (b.subject ?? []).slice(0, 3),
    url: b.key ? `https://openlibrary.org${b.key}` : "https://openlibrary.org",
  }));
}

export async function getCountryInfo(country: string) {
  const clean = country.trim().slice(0, 80);
  if (!clean) throw new Error("Précise le nom d'un pays.");

  let res = await fetch(
    `https://restcountries.com/v3.1/translation/${encodeURIComponent(clean)}?fields=name,translations,capital,population,area,region,subregion,languages,currencies,timezones`,
    { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
  );
  if (!res.ok) {
    res = await fetch(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(clean)}?fields=name,translations,capital,population,area,region,subregion,languages,currencies,timezones`,
      { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
    );
  }
  if (!res.ok) throw new Error(`Pays introuvable : "${clean}"`);
  const list = (await res.json()) as Array<{
    name?: { common?: string; official?: string };
    translations?: { fra?: { common?: string; official?: string } };
    capital?: string[];
    population?: number;
    area?: number;
    region?: string;
    subregion?: string;
    languages?: Record<string, string>;
    currencies?: Record<string, { name?: string; symbol?: string }>;
    timezones?: string[];
  }>;

  const first = list[0];
  if (!first) throw new Error(`Pays introuvable : "${clean}"`);

  return {
    name: first.translations?.fra?.common ?? first.name?.common ?? clean,
    officialName: first.translations?.fra?.official ?? first.name?.official ?? null,
    capital: first.capital?.[0] ?? null,
    region: [first.region, first.subregion].filter(Boolean).join(" · "),
    population: first.population ?? null,
    areaKm2: first.area ?? null,
    languages: Object.values(first.languages ?? {}).slice(0, 5),
    currencies: Object.entries(first.currencies ?? {}).map(
      ([code, info]) => `${code} (${info.name ?? ""}${info.symbol ? ` ${info.symbol}` : ""})`,
    ),
    timezones: (first.timezones ?? []).slice(0, 4),
  };
}

export async function defineOrTranslateTerm(
  term: string,
  kind: "french" | "english" | "japanese" = "french",
) {
  const clean = term.trim().slice(0, 80);
  if (!clean) throw new Error("Précise un mot ou une expression.");

  if (kind === "japanese") {
    const res = await fetch(
      `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(clean)}`,
      { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
    );
    if (!res.ok) throw new Error(`Dictionnaire japonais indisponible (${res.status})`);
    const data = (await res.json()) as {
      data?: Array<{
        japanese?: Array<{ word?: string; reading?: string }>;
        senses?: Array<{ english_definitions?: string[]; parts_of_speech?: string[] }>;
        jlpt?: string[];
      }>;
    };
    return (data.data ?? []).slice(0, 4).map((entry) => ({
      word: entry.japanese?.[0]?.word ?? entry.japanese?.[0]?.reading ?? clean,
      reading: entry.japanese?.[0]?.reading ?? null,
      jlpt: entry.jlpt?.[0] ?? null,
      meanings: (entry.senses ?? [])
        .slice(0, 2)
        .map((s) => (s.english_definitions ?? []).slice(0, 4).join(", ")),
      url: `https://jisho.org/word/${encodeURIComponent(entry.japanese?.[0]?.word ?? clean)}`,
    }));
  }

  if (kind === "english") {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
    );
    if (!res.ok) throw new Error(`Mot anglais introuvable : "${clean}"`);
    const data = (await res.json()) as Array<{
      word?: string;
      phonetic?: string;
      meanings?: Array<{
        partOfSpeech?: string;
        definitions?: Array<{ definition?: string; example?: string }>;
      }>;
    }>;
    const first = data[0];
    return {
      word: first?.word ?? clean,
      phonetic: first?.phonetic ?? null,
      definitions: (first?.meanings ?? []).slice(0, 3).map((m) => ({
        partOfSpeech: m.partOfSpeech ?? "",
        definition: m.definitions?.[0]?.definition ?? "",
        example: m.definitions?.[0]?.example ?? null,
      })),
    };
  }

  // Français : Wiktionnaire FR
  const wiktRes = await fetch(
    `https://fr.wiktionary.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(clean.toLowerCase())}&format=json`,
    { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
  );
  if (!wiktRes.ok) throw new Error(`Wiktionnaire indisponible (${wiktRes.status})`);
  const wiktData = (await wiktRes.json()) as {
    query?: { pages?: Record<string, { title?: string; extract?: string }> };
  };
  const page = Object.values(wiktData.query?.pages ?? {})[0];
  return {
    word: page?.title ?? clean,
    extract: page?.extract?.slice(0, 900) ?? "Aucune entrée trouvée sur le Wiktionnaire.",
    url: `https://fr.wiktionary.org/wiki/${encodeURIComponent(clean.toLowerCase())}`,
  };
}

export async function searchRecipesMealDb(query: string) {
  const clean = query.trim().slice(0, 80);
  if (!clean) throw new Error("Précise un plat ou un ingrédient.");

  const res = await fetch(
    `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(clean)}`,
    { signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) },
  );
  if (!res.ok) throw new Error(`Service recettes indisponible (${res.status})`);
  const data = (await res.json()) as { meals?: Array<Record<string, string | null>> | null };
  const meals = (data.meals ?? []).slice(0, 2);

  return meals.map((m) => {
    const ingredients: string[] = [];
    for (let i = 1; i <= 15; i += 1) {
      const ing = m[`strIngredient${i}`]?.trim();
      const measure = m[`strMeasure${i}`]?.trim();
      if (ing) ingredients.push(measure ? `${ing} (${measure})` : ing);
    }
    return {
      title: m["strMeal"] ?? clean,
      category: m["strCategory"] ?? null,
      cuisine: m["strArea"] ?? null,
      ingredients: ingredients.slice(0, 12),
      instructions: (m["strInstructions"] ?? "").replace(/\s+/g, " ").trim().slice(0, 500),
      url: m["strSource"] || `https://www.themealdb.com/meal/${m["idMeal"] ?? ""}`,
    };
  });
}
