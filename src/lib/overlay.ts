import { DEFAULT_LEAGUE_SLUG, getLeagueOrDefault } from "./leagues";
import type { KnownFaction, OverlayConfig, OverlayLayout } from "./types";

export const OVERLAY_LAYOUTS: readonly OverlayLayout[] = [
  "compact-bar",
  "mini-map",
  "full-hud",
] as const;

export const LAYOUT_DIMENSIONS: Record<OverlayLayout, { width: number; height: number; label: string }> = {
  "compact-bar": { width: 560, height: 96, label: "Compact Bar" },
  "mini-map": { width: 360, height: 360, label: "Atlas Mini-Map" },
  "full-hud": { width: 420, height: 280, label: "Full War HUD" },
};

export const DEFAULT_OVERLAY_CONFIG: OverlayConfig = {
  league: DEFAULT_LEAGUE_SLUG,
  layout: "compact-bar",
  faction: null,
  account: "",
  opacity: 0.92,
  scale: 1,
};

function firstParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val;
}

function parseFactionParam(raw?: string): KnownFaction | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === "ezomyte") return "Ezomyte";
  if (lower === "maraketh") return "Maraketh";
  if (lower === "karui") return "Karui";
  return null;
}

function parseClampedNumber(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)) * 100) / 100;
}

export function parseOverlayConfig(
  params: Record<string, string | string[] | undefined>
): OverlayConfig {
  const league = getLeagueOrDefault(firstParam(params.league)).slug;
  const rawLayout = firstParam(params.layout)?.trim().toLowerCase() as OverlayLayout | undefined;
  const layout: OverlayLayout =
    rawLayout && OVERLAY_LAYOUTS.includes(rawLayout) ? rawLayout : DEFAULT_OVERLAY_CONFIG.layout;

  const faction = parseFactionParam(firstParam(params.faction));
  const account = (firstParam(params.account) ?? "").trim().slice(0, 64);
  const opacity = parseClampedNumber(firstParam(params.opacity), DEFAULT_OVERLAY_CONFIG.opacity, 0.2, 1);
  const scale = parseClampedNumber(firstParam(params.scale), DEFAULT_OVERLAY_CONFIG.scale, 0.75, 1.5);

  return {
    league,
    layout,
    faction,
    account,
    opacity,
    scale,
  };
}

export function buildOverlayPath(config: OverlayConfig): string {
  const qs = new URLSearchParams();
  qs.set("league", config.league);
  qs.set("layout", config.layout);
  if (config.faction) qs.set("faction", config.faction);
  if (config.account.trim()) qs.set("account", config.account.trim());
  qs.set("opacity", String(config.opacity));
  qs.set("scale", String(config.scale));
  return `/overlay?${qs.toString()}`;
}
