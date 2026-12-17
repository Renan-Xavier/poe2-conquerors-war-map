import { describe, expect, it } from "vitest";
import { resolveLeague } from "../leagues";
import {
  fetchLiveCastles,
  normalizeFlags,
  parseCacheControlMaxAge,
  parseRawCastlesPayload,
  summarizeSnapshot,
} from "../poe-api";

describe("poe-api normalization", () => {
  const league = resolveLeague("conquerors")!;

  it("normalizes snake_case and camelCase flag variants and null flags safely", () => {
    expect(normalizeFlags(null)).toEqual({ bloodMoon: false, underAttack: false, rawKeys: [] });
    expect(normalizeFlags({ blood_moon: true, under_attack: 1 })).toEqual({
      bloodMoon: true,
      underAttack: true,
      rawKeys: ["blood_moon", "under_attack"],
    });
    expect(normalizeFlags({ bloodMoon: true, custom_event: true, inactive: false })).toEqual({
      bloodMoon: true,
      underAttack: false,
      rawKeys: ["bloodMoon", "custom_event"],
    });
  });

  it("handles unknown factions, clamps strength/commanders, and computes faction summary", () => {
    const snap = parseRawCastlesPayload(
      {
        meta: { last_update: "2026-12-17T03:00:00Z" },
        data: [
          {
            index: 0,
            block_x: -2,
            block_y: 12,
            captured: "2026-12-14T12:00:00Z",
            faction: "Ezomyte",
            account: "Hero#1234",
            relative_strength: 1.4,
            commanders: 24,
            adjacent_castle_indices: [1],
            flags: { blood_moon: true },
          },
          {
            index: 1,
            block_x: 3,
            block_y: 5,
            captured: "2026-12-15T12:00:00Z",
            faction: "VaalMystery",
            account: "Rogue#9999",
            relative_strength: -0.2,
            commanders: -5,
            adjacent_castle_indices: [0],
            flags: {},
          },
        ],
      },
      league
    );

    expect(snap.castles[0].relativeStrength).toBe(1);
    expect(snap.castles[0].flags.bloodMoon).toBe(true);
    expect(snap.castles[1].faction).toBe("Unknown");
    expect(snap.castles[1].relativeStrength).toBe(0);
    expect(snap.castles[1].commanders).toBe(0);

    const summary = summarizeSnapshot(snap);
    expect(summary.totalCastles).toBe(2);
    expect(summary.counts.Ezomyte).toBe(1);
    expect(summary.counts.Unknown).toBe(1);
    expect(summary.bloodMoonCount).toBe(1);
    expect(summary.underAttackCount).toBe(0);
    expect(summary.totalCommanders).toBe(24);
  });

  it("fetches and normalizes from injected fetch implementation", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          meta: { last_update: "2026-12-17T03:05:00Z" },
          data: [
            {
              index: 7,
              block_x: 1,
              block_y: 2,
              captured: "2026-12-16T00:00:00Z",
              faction: "Karui",
              account: "Kaom#1111",
              relative_strength: 0.5,
              commanders: 10,
              adjacent_castle_indices: [],
              flags: { under_attack: true },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const { snapshot, summary } = await fetchLiveCastles(league, fakeFetch);
    expect(snapshot.castles).toHaveLength(1);
    expect(summary.counts.Karui).toBe(1);
    expect(summary.underAttackCount).toBe(1);
  });

  it("rejects null/empty/non-integer indices, deduplicates indices, and guards Infinity commanders", () => {
    const snap = parseRawCastlesPayload(
      {
        meta: { last_update: "2026-12-17T03:05:00Z" },
        data: [
          { index: null, block_x: null, block_y: "", faction: "Ezomyte" },
          { index: -1, block_x: 0, block_y: 0, faction: "Ezomyte" },
          { index: 1.5, block_x: 0, block_y: 0, faction: "Ezomyte" },
          {
            index: 0,
            block_x: 1,
            block_y: 2,
            faction: "Ezomyte",
            account: "First#1",
            commanders: Infinity,
          },
          {
            index: 0,
            block_x: 9,
            block_y: 9,
            faction: "Karui",
            account: "Duplicate#2",
            commanders: 5,
          },
        ],
      },
      league
    );

    expect(snap.castles).toHaveLength(1);
    expect(snap.castles[0].index).toBe(0);
    expect(snap.castles[0].account).toBe("First#1");
    expect(snap.castles[0].commanders).toBe(0);
  });

  it("parses and clamps GGG Cache-Control max-age header safely", () => {
    expect(parseCacheControlMaxAge("max-age=249")).toBe(249);
    expect(parseCacheControlMaxAge("public, max-age=12")).toBe(15);
    expect(parseCacheControlMaxAge("max-age=900")).toBe(300);
    expect(parseCacheControlMaxAge(null)).toBe(60);
    expect(parseCacheControlMaxAge("no-cache")).toBe(60);
  });
});
