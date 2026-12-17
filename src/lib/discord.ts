import type { Faction, LeagueSlug, WarEvent, WarEventType } from "./types";

export interface DiscordConfig {
  webhookUrl: string;
  leagues: LeagueSlug[];
  eventTypes: WarEventType[];
  watchAccounts?: string[];
  publicAppUrl?: string;
}

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description: string;
  color: number;
  url?: string;
  timestamp: string;
  fields: DiscordEmbedField[];
  footer: { text: string };
}

const FACTION_COLORS: Record<Faction, number> = {
  Ezomyte: 0x4ea8de,
  Maraketh: 0xe09f3e,
  Karui: 0xd64545,
  Unknown: 0x8b949e,
};

const BLOOD_MOON_COLOR = 0xdc2626;
const UNDER_ATTACK_COLOR = 0xf59e0b;

export function filterDiscordEvents(events: WarEvent[], config: DiscordConfig): WarEvent[] {
  if (config.leagues.length === 0 || config.eventTypes.length === 0) {
    return [];
  }
  const leagueSet = new Set(config.leagues);
  const typeSet = new Set(config.eventTypes);
  const watchSet = new Set(
    (config.watchAccounts ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean)
  );

  return events.filter((ev) => {
    if (!leagueSet.has(ev.league)) return false;
    if (!typeSet.has(ev.type)) return false;
    if (watchSet.size > 0) {
      const currMatch = watchSet.has(ev.account.toLowerCase());
      const prevMatch = ev.previousAccount ? watchSet.has(ev.previousAccount.toLowerCase()) : false;
      if (!currMatch && !prevMatch) return false;
    }
    return true;
  });
}

function formatEventTitle(ev: WarEvent): string {
  switch (ev.type) {
    case "capture":
      return `Castle #${ev.castleIndex} Captured by ${ev.faction}`;
    case "blood_moon_start":
      return `Blood Moon Rises over Castle #${ev.castleIndex}`;
    case "blood_moon_end":
      return `Blood Moon Fades at Castle #${ev.castleIndex}`;
    case "under_attack_start":
      return `Siege Started at Castle #${ev.castleIndex}`;
    case "under_attack_end":
      return `Siege Ended at Castle #${ev.castleIndex}`;
  }
}

function formatEventDescription(ev: WarEvent): string {
  if (ev.type === "capture") {
    const prevPart =
      ev.previousFaction && ev.previousAccount
        ? `Previous holder: **${ev.previousAccount}** (${ev.previousFaction})`
        : "Previous state unknown";
    return `**${ev.account}** claimed Castle #${ev.castleIndex} for **${ev.faction}**.\n${prevPart}`;
  }
  return `Current holder: **${ev.account}** (**${ev.faction}**) at Atlas block \`(${ev.blockX}, ${ev.blockY})\`.`;
}

function getEmbedColor(ev: WarEvent): number {
  if (ev.type === "blood_moon_start") return BLOOD_MOON_COLOR;
  if (ev.type === "under_attack_start") return UNDER_ATTACK_COLOR;
  return FACTION_COLORS[ev.faction] ?? FACTION_COLORS.Unknown;
}

export function buildDiscordEmbeds(events: WarEvent[], publicAppUrl?: string): DiscordEmbed[] {
  const trimmed = publicAppUrl?.trim().replace(/\/+$/, "") ?? "";
  const cleanBase = /^https?:\/\//i.test(trimmed) ? trimmed : "";

  return events.map((ev) => {
    const url = cleanBase
      ? `${cleanBase}/?league=${encodeURIComponent(ev.league)}&castle=${ev.castleIndex}`
      : undefined;

    return {
      title: formatEventTitle(ev),
      description: formatEventDescription(ev),
      color: getEmbedColor(ev),
      ...(url ? { url } : {}),
      timestamp: ev.timestamp,
      fields: [
        { name: "Atlas Block", value: `(${ev.blockX}, ${ev.blockY})`, inline: true },
        {
          name: "Relative Strength",
          value: `${Math.round(ev.relativeStrength * 100)}%`,
          inline: true,
        },
        { name: "Commanders", value: String(ev.commanders), inline: true },
      ],
      footer: { text: `PoE2 Conquerors War Map • ${ev.league}` },
    };
  });
}

export async function sendDiscordAlerts(
  events: WarEvent[],
  config: DiscordConfig,
  fetchImpl: typeof fetch = fetch
): Promise<{ sentBatches: number; sentEvents: number }> {
  const webhookUrl = config.webhookUrl?.trim();
  if (!webhookUrl) {
    return { sentBatches: 0, sentEvents: 0 };
  }

  const matched = filterDiscordEvents(events, config);
  if (matched.length === 0) {
    return { sentBatches: 0, sentEvents: 0 };
  }

  const embeds = buildDiscordEmbeds(matched, config.publicAppUrl);
  let sentBatches = 0;

  for (let i = 0; i < embeds.length; i += 10) {
    const batch = embeds.slice(i, i + 10);
    const res = await fetchImpl(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Conquerors of Wraeclast Herald",
        embeds: batch,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Discord webhook returned HTTP ${res.status}`);
    }
    sentBatches += 1;
  }

  return { sentBatches, sentEvents: matched.length };
}
