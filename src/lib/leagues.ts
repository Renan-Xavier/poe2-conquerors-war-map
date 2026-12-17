import type { LeagueDef, LeagueSlug } from "./types";

export const GGG_CASTLES_BASE_URL = "https://web.poecdn.com/api/endgame-castles";

export const DEFAULT_LEAGUE_SLUG: LeagueSlug = "conquerors";

export const LEAGUES: readonly LeagueDef[] = [
  {
    slug: "conquerors",
    apiName: "Conquerors of Wraeclast",
    shortLabel: "Trade",
    description: "Standard Conquerors of Wraeclast Trade League",
  },
  {
    slug: "ssf",
    apiName: "SSF Conquerors of Wraeclast",
    shortLabel: "SSF",
    description: "Solo Self-Found Conquerors of Wraeclast",
  },
  {
    slug: "hc",
    apiName: "HC Conquerors of Wraeclast",
    shortLabel: "HC",
    description: "Hardcore Conquerors of Wraeclast",
  },
  {
    slug: "hc-ssf",
    apiName: "HC SSF Conquerors of Wraeclast",
    shortLabel: "HC SSF",
    description: "Hardcore Solo Self-Found Conquerors of Wraeclast",
  },
] as const;

const LEAGUE_BY_SLUG = new Map<string, LeagueDef>(LEAGUES.map((l) => [l.slug, l]));
const LEAGUE_BY_API_NAME = new Map<string, LeagueDef>(
  LEAGUES.map((l) => [l.apiName.toLowerCase(), l])
);

export function resolveLeague(slug?: string | null): LeagueDef | null {
  if (!slug) return null;
  const trimmed = slug.trim();
  if (!trimmed) return null;
  return LEAGUE_BY_SLUG.get(trimmed.toLowerCase()) ?? LEAGUE_BY_API_NAME.get(trimmed.toLowerCase()) ?? null;
}

export function getLeagueOrDefault(slug?: string | null): LeagueDef {
  return resolveLeague(slug) ?? LEAGUES[0];
}

export function buildGggCastlesUrl(league: LeagueDef): string {
  return `${GGG_CASTLES_BASE_URL}/${encodeURIComponent(league.apiName)}`;
}
