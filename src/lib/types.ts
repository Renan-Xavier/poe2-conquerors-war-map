export type Faction = "Ezomyte" | "Maraketh" | "Karui" | "Unknown";

export type KnownFaction = "Ezomyte" | "Maraketh" | "Karui";

export type LeagueSlug = "conquerors" | "ssf" | "hc" | "hc-ssf";

export interface LeagueDef {
  slug: LeagueSlug;
  apiName: string;
  shortLabel: string;
  description: string;
}

export interface CastleFlags {
  bloodMoon: boolean;
  underAttack: boolean;
  rawKeys: string[];
}

export interface Castle {
  index: number;
  blockX: number;
  blockY: number;
  captured: string;
  faction: Faction;
  account: string;
  relativeStrength: number;
  commanders: number;
  adjacentIndices: number[];
  flags: CastleFlags;
}

export interface FactionCounts {
  Ezomyte: number;
  Maraketh: number;
  Karui: number;
  Unknown: number;
}

export interface WarSummary {
  totalCastles: number;
  counts: FactionCounts;
  percentages: FactionCounts;
  totalCommanders: number;
  avgStrength: number;
  bloodMoonCount: number;
  underAttackCount: number;
}

export interface WarSnapshot {
  league: LeagueSlug;
  leagueApiName: string;
  lastUpdate: string;
  fetchedAt: string;
  castles: Castle[];
}

export type WarEventType =
  | "capture"
  | "blood_moon_start"
  | "blood_moon_end"
  | "under_attack_start"
  | "under_attack_end";

export interface WarEvent {
  id: string;
  type: WarEventType;
  timestamp: string;
  league: LeagueSlug;
  castleIndex: number;
  blockX: number;
  blockY: number;
  faction: Faction;
  previousFaction?: Faction;
  account: string;
  previousAccount?: string;
  relativeStrength: number;
  commanders: number;
}

/**
 * Compact per-castle tuple stored in timelapse frames:
 * [index, factionCode (0=Ezomyte,1=Maraketh,2=Karui,3=Unknown), strengthPct (0..100), commanders, flagsMask (1=bloodMoon,2=underAttack)]
 */
export type CompactCastleTuple = [number, number, number, number, number];

export interface TimelapseFrame {
  t: string;
  counts: [number, number, number]; // [Ezomyte, Maraketh, Karui]
  castles: CompactCastleTuple[];
}

export interface FactionTimelinePoint {
  t: string;
  Ezomyte: number;
  Maraketh: number;
  Karui: number;
}

export interface HistoryStats {
  heatmap: Record<string, number>;
  topConquerors: Record<string, number>;
  factionTimeline: FactionTimelinePoint[];
  totalCapturesRecorded: number;
}

export interface HistoryBundle {
  league: LeagueSlug;
  hasHistory: boolean;
  events: WarEvent[];
  timelapse: TimelapseFrame[];
  stats: HistoryStats;
}

export type OverlayLayout = "compact-bar" | "mini-map" | "full-hud";

export interface OverlayConfig {
  league: LeagueSlug;
  layout: OverlayLayout;
  faction: KnownFaction | null;
  account: string;
  opacity: number;
  scale: number;
}
