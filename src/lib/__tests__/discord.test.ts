import { describe, expect, it } from "vitest";
import { buildDiscordEmbeds, filterDiscordEvents, sendDiscordAlerts } from "../discord";
import type { WarEvent } from "../types";

function makeEvent(overrides: Partial<WarEvent> = {}): WarEvent {
  return {
    id: "ev-1",
    type: "capture",
    timestamp: "2026-12-17T03:05:00Z",
    league: "conquerors",
    castleIndex: 42,
    blockX: -5,
    blockY: 8,
    faction: "Ezomyte",
    previousFaction: "Karui",
    account: "GuildMate#1234",
    previousAccount: "Rival#9999",
    relativeStrength: 0.82,
    commanders: 30,
    ...overrides,
  };
}

describe("discord alert engine", () => {
  it("filters events by league, event type, and optional watch accounts", () => {
    const events = [
      makeEvent({ id: "1", league: "conquerors", type: "capture", account: "GuildMate#1234" }),
      makeEvent({ id: "2", league: "ssf", type: "capture", account: "GuildMate#1234" }),
      makeEvent({ id: "3", league: "conquerors", type: "blood_moon_end", account: "GuildMate#1234" }),
      makeEvent({
        id: "4",
        league: "conquerors",
        type: "capture",
        account: "Other#1",
        previousAccount: "guildmate#1234",
      }),
      makeEvent({ id: "5", league: "conquerors", type: "blood_moon_start", account: "Stranger#5" }),
    ];

    const filtered = filterDiscordEvents(events, {
      webhookUrl: "https://discord.com/api/webhooks/test/token",
      leagues: ["conquerors"],
      eventTypes: ["capture", "blood_moon_start"],
      watchAccounts: ["GuildMate#1234"],
    });

    expect(filtered.map((e) => e.id)).toEqual(["1", "4"]);
  });

  it("builds faction-colored embeds with deep-links", () => {
    const embeds = buildDiscordEmbeds(
      [
        makeEvent({ faction: "Ezomyte", type: "capture", castleIndex: 12 }),
        makeEvent({ faction: "Maraketh", type: "blood_moon_start", castleIndex: 19 }),
      ],
      "https://war.example.com"
    );

    expect(embeds).toHaveLength(2);
    expect(embeds[0].color).toBe(0x4ea8de);
    expect(embeds[0].url).toBe("https://war.example.com/?league=conquerors&castle=12");
    expect(embeds[1].color).toBe(0xdc2626);
    expect(embeds[1].title).toContain("Blood Moon");
  });

  it("batches >10 embeds into chunks of at most 10 and skips network calls when disabled", async () => {
    const calls: number[] = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { embeds: unknown[] };
      calls.push(body.embeds.length);
      return new Response(null, { status: 204 });
    };

    const many = Array.from({ length: 23 }, (_, i) => makeEvent({ id: `ev-${i}`, castleIndex: i }));
    const sent = await sendDiscordAlerts(
      many,
      {
        webhookUrl: "https://discord.com/api/webhooks/test/token",
        leagues: ["conquerors"],
        eventTypes: ["capture"],
      },
      mockFetch
    );
    expect(sent).toEqual({ sentBatches: 3, sentEvents: 23 });
    expect(calls).toEqual([10, 10, 3]);

    calls.length = 0;
    const skipped = await sendDiscordAlerts(
      many,
      { webhookUrl: "", leagues: ["conquerors"], eventTypes: ["capture"] },
      mockFetch
    );
    expect(skipped).toEqual({ sentBatches: 0, sentEvents: 0 });
    expect(calls).toEqual([]);
  });

  it("matches nothing when leagues/eventTypes are empty and rejects non-http(s) embed URLs", () => {
    const events = [makeEvent({ id: "1", league: "conquerors", type: "capture" })];
    expect(
      filterDiscordEvents(events, {
        webhookUrl: "https://discord.com/api/webhooks/test/token",
        leagues: [],
        eventTypes: ["capture"],
      })
    ).toEqual([]);

    expect(
      filterDiscordEvents(events, {
        webhookUrl: "https://discord.com/api/webhooks/test/token",
        leagues: ["conquerors"],
        eventTypes: [],
      })
    ).toEqual([]);

    const embeds = buildDiscordEmbeds(events, "javascript:alert(1)");
    expect(embeds[0].url).toBeUndefined();
  });
});
