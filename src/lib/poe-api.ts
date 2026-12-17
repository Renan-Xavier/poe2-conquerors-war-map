import { buildGggCastlesUrl } from "./leagues";
import type {
  Castle,
  CastleFlags,
  Faction,
  FactionCounts,
  LeagueDef,
  WarSnapshot,
  WarSummary,
} from "./types";

const KNOWN_FACTIONS = new Set<Faction>(["Ezomyte", "Maraketh", "Karui"]);

const BLOOD_MOON_KEYS = new Set(["blood_moon", "bloodmoon", "is_blood_moon", "bloodMoon"]);
const UNDER_ATTACK_KEYS = new Set([
  "under_attack",
  "underattack",
  "is_under_attack",
  "underAttack",
  "attacked",
]);

export function normalizeFaction(raw: unknown): Faction {
  if (typeof raw !== "string") return "Unknown";
  const trimmed = raw.trim();
  if (KNOWN_FACTIONS.has(trimmed as Faction)) {
    return trimmed as Faction;
  }
  const lower = trimmed.toLowerCase();
  if (lower === "ezomyte") return "Ezomyte";
  if (lower === "maraketh") return "Maraketh";
  if (lower === "karui") return "Karui";
  return "Unknown";
}

export function normalizeFlags(rawFlags: unknown): CastleFlags {
  if (!rawFlags || typeof rawFlags !== "object" || Array.isArray(rawFlags)) {
    return { bloodMoon: false, underAttack: false, rawKeys: [] };
  }

  let bloodMoon = false;
  let underAttack = false;
  const rawKeys: string[] = [];

  for (const [key, value] of Object.entries(rawFlags as Record<string, unknown>)) {
    if (!value) continue;
    rawKeys.push(key);
    const normalized = key.toLowerCase().replace(/[^a-z]/g, "");
    if (BLOOD_MOON_KEYS.has(key) || normalized.includes("bloodmoon")) {
      bloodMoon = true;
    }
    if (UNDER_ATTACK_KEYS.has(key) || normalized.includes("underattack")) {
      underAttack = true;
    }
  }

  return { bloodMoon, underAttack, rawKeys };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function parseStrictFiniteNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

interface RawCastleRecord {
  index?: unknown;
  block_x?: unknown;
  block_y?: unknown;
  captured?: unknown;
  faction?: unknown;
  account?: unknown;
  relative_strength?: unknown;
  commanders?: unknown;
  adjacent_castle_indices?: unknown;
  flags?: unknown;
}

export function parseRawCastlesPayload(raw: unknown, league: LeagueDef): WarSnapshot {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid GGG castles payload: expected object");
  }

  const record = raw as { data?: unknown; meta?: { last_update?: unknown } };
  if (!Array.isArray(record.data)) {
    throw new Error("Invalid GGG castles payload: missing data array");
  }

  const fetchedAt = new Date().toISOString();
  const lastUpdate =
    typeof record.meta?.last_update === "string" && record.meta.last_update.trim()
      ? record.meta.last_update
      : fetchedAt;

  const castles: Castle[] = [];
  const seenIndices = new Set<number>();

  for (const entry of record.data as RawCastleRecord[]) {
    if (!entry || typeof entry !== "object") continue;
    const index = parseStrictFiniteNumber(entry.index);
    const blockX = parseStrictFiniteNumber(entry.block_x);
    const blockY = parseStrictFiniteNumber(entry.block_y);
    if (
      index === null ||
      !Number.isInteger(index) ||
      index < 0 ||
      blockX === null ||
      blockY === null ||
      seenIndices.has(index)
    ) {
      continue;
    }
    seenIndices.add(index);

    const adjacentIndices = Array.isArray(entry.adjacent_castle_indices)
      ? Array.from(
          new Set(
            entry.adjacent_castle_indices
              .map((v) => parseStrictFiniteNumber(v))
              .filter((n): n is number => n !== null && Number.isInteger(n) && n >= 0 && n !== index)
          )
        )
      : [];

    const rawCmd = parseStrictFiniteNumber(entry.commanders);
    const rawStr = parseStrictFiniteNumber(entry.relative_strength);

    castles.push({
      index,
      blockX,
      blockY,
      captured:
        typeof entry.captured === "string" && entry.captured.trim() ? entry.captured : lastUpdate,
      faction: normalizeFaction(entry.faction),
      account:
        typeof entry.account === "string" && entry.account.trim() ? entry.account.trim() : "Unclaimed",
      relativeStrength: clamp(rawStr ?? 0, 0, 1),
      commanders: rawCmd !== null ? Math.max(0, Math.floor(rawCmd)) : 0,
      adjacentIndices,
      flags: normalizeFlags(entry.flags),
    });
  }

  castles.sort((a, b) => a.index - b.index);

  return {
    league: league.slug,
    leagueApiName: league.apiName,
    lastUpdate,
    fetchedAt,
    castles,
  };
}

export function summarizeSnapshot(snapshot: WarSnapshot): WarSummary {
  const counts: FactionCounts = {
    Ezomyte: 0,
    Maraketh: 0,
    Karui: 0,
    Unknown: 0,
  };

  let totalCommanders = 0;
  let strengthSum = 0;
  let bloodMoonCount = 0;
  let underAttackCount = 0;

  for (const c of snapshot.castles) {
    counts[c.faction] += 1;
    totalCommanders += c.commanders;
    strengthSum += c.relativeStrength;
    if (c.flags.bloodMoon) bloodMoonCount += 1;
    if (c.flags.underAttack) underAttackCount += 1;
  }

  const totalCastles = snapshot.castles.length;
  const pct = (n: number) => (totalCastles > 0 ? Math.round((n / totalCastles) * 1000) / 10 : 0);

  return {
    totalCastles,
    counts,
    percentages: {
      Ezomyte: pct(counts.Ezomyte),
      Maraketh: pct(counts.Maraketh),
      Karui: pct(counts.Karui),
      Unknown: pct(counts.Unknown),
    },
    totalCommanders,
    avgStrength: totalCastles > 0 ? Math.round((strengthSum / totalCastles) * 1000) / 1000 : 0,
    bloodMoonCount,
    underAttackCount,
  };
}

export function parseCacheControlMaxAge(header: string | null): number {
  if (!header) return 60;
  const match = header.match(/max-age=(\d+)/i);
  if (!match) return 60;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return 60;
  return Math.min(300, Math.max(15, Math.floor(parsed)));
}

export async function fetchLiveCastles(
  league: LeagueDef,
  fetchImpl: typeof fetch = fetch
): Promise<{ snapshot: WarSnapshot; summary: WarSummary; cacheMaxAgeSec: number }> {
  const url = buildGggCastlesUrl(league);
  const res = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "PoE2-Conquerors-War-Map/1.0 (+https://github.com)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`GGG API returned HTTP ${res.status} for ${league.apiName}`);
  }

  const cacheMaxAgeSec = parseCacheControlMaxAge(res.headers.get("cache-control"));
  const raw = (await res.json()) as unknown;
  const snapshot = parseRawCastlesPayload(raw, league);
  const summary = summarizeSnapshot(snapshot);
  return { snapshot, summary, cacheMaxAgeSec };
}
