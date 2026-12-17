import type { Faction, KnownFaction } from "./types";

export interface FactionVisual {
  name: Faction;
  stronghold: string;
  hex: string;
  glowHex: string;
  accentHex: string;
  badgeClass: string;
  borderClass: string;
  textClass: string;
  crestSrc: string;
}

export const KNOWN_FACTIONS: readonly KnownFaction[] = ["Ezomyte", "Maraketh", "Karui"] as const;

export const FACTION_THEME: Record<Faction, FactionVisual> = {
  Ezomyte: {
    name: "Ezomyte",
    stronghold: "River Keep",
    hex: "#4ea8de",
    glowHex: "rgba(78, 168, 222, 0.45)",
    accentHex: "#a8d8f7",
    badgeClass: "bg-[#4ea8de]/15 text-[#8ccdf5] border-[#4ea8de]/40",
    borderClass: "border-[#4ea8de]/50",
    textClass: "text-[#7cc4f0]",
    crestSrc: "/images/crest-ezomyte.jpg",
  },
  Maraketh: {
    name: "Maraketh",
    stronghold: "Desert Rampart",
    hex: "#e09f3e",
    glowHex: "rgba(224, 159, 62, 0.45)",
    accentHex: "#f5cb7a",
    badgeClass: "bg-[#e09f3e]/15 text-[#f2c472] border-[#e09f3e]/40",
    borderClass: "border-[#e09f3e]/50",
    textClass: "text-[#ebb960]",
    crestSrc: "/images/crest-maraketh.jpg",
  },
  Karui: {
    name: "Karui",
    stronghold: "Island Stronghold",
    hex: "#d64545",
    glowHex: "rgba(214, 69, 69, 0.45)",
    accentHex: "#2a9d8f",
    badgeClass: "bg-[#d64545]/15 text-[#f28585] border-[#d64545]/40",
    borderClass: "border-[#d64545]/50",
    textClass: "text-[#ed7474]",
    crestSrc: "/images/crest-karui.jpg",
  },
  Unknown: {
    name: "Unknown",
    stronghold: "Unclaimed Bastion",
    hex: "#8b949e",
    glowHex: "rgba(139, 148, 158, 0.35)",
    accentHex: "#c9d1d9",
    badgeClass: "bg-zinc-700/30 text-zinc-300 border-zinc-600/50",
    borderClass: "border-zinc-600/50",
    textClass: "text-zinc-300",
    crestSrc: "/images/crest-ezomyte.jpg",
  },
};

export function formatDurationCompact(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}
