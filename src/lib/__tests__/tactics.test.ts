import { describe, expect, it } from "vitest";
import {
  buildUniqueEdges,
  computeAccountHoldings,
  computeCaptureActivityTimeline,
  computeChokepoints,
  computeLongestHeld,
  computeRecentCaptures,
  computeSoftTargets,
  computeVulnerableDefenses,
  getFrontlineIndices,
} from "../tactics";
import type { Castle, Faction } from "../types";

function makeCastle(
  index: number,
  faction: Faction,
  adjacentIndices: number[],
  overrides: Partial<Castle> = {}
): Castle {
  return {
    index,
    blockX: index,
    blockY: 0,
    captured: "2026-12-15T00:00:00Z",
    faction,
    account: `Player${index}#1000`,
    relativeStrength: 0.5,
    commanders: 20,
    adjacentIndices,
    flags: { bloodMoon: false, underAttack: false, rawKeys: [] },
    ...overrides,
  };
}

describe("tactics graph engine", () => {
  it("detects frontline edges and ranks soft enemy targets accurately", () => {
    const castles: Castle[] = [
      makeCastle(0, "Ezomyte", [1, 3], { relativeStrength: 0.7, commanders: 40 }),
      makeCastle(1, "Maraketh", [0, 2], { relativeStrength: 0.1, commanders: 2 }),
      makeCastle(2, "Maraketh", [1], { relativeStrength: 0.9, commanders: 100 }),
      makeCastle(3, "Karui", [0], { relativeStrength: 0.85, commanders: 60 }),
    ];

    const edges = buildUniqueEdges(castles);
    expect(edges).toHaveLength(3);
    expect(edges.filter((e) => e.contested)).toHaveLength(2);

    const frontline = getFrontlineIndices(castles);
    expect(Array.from(frontline).sort()).toEqual([0, 1, 3]);

    const targets = computeSoftTargets(castles, "Ezomyte");
    expect(targets.map((t) => t.castle.index)).toEqual([1, 3]);
    expect(targets[0].vulnerabilityScore).toBeGreaterThan(targets[1].vulnerabilityScore);

    const vulnerable = computeVulnerableDefenses(castles, "Maraketh");
    expect(vulnerable.map((v) => v.castle.index)).toEqual([1]);
  });

  it("identifies articulation points and highest betweenness bridge nodes", () => {
    // Barbell-like chain: 0-1-2-3-4 where 2 is the central articulation bridge
    const castles: Castle[] = [
      makeCastle(0, "Ezomyte", [1]),
      makeCastle(1, "Ezomyte", [0, 2]),
      makeCastle(2, "Ezomyte", [1, 3]),
      makeCastle(3, "Maraketh", [2, 4]),
      makeCastle(4, "Maraketh", [3]),
    ];

    const chokepoints = computeChokepoints(castles);
    expect(chokepoints[0].castle.index).toBe(2);
    expect(chokepoints[0].isArticulation).toBe(true);
    expect(chokepoints[0].betweenness).toBeGreaterThan(0);
  });

  it("handles disconnected graphs, dangling neighbor indices, and computes rankings without NaN", () => {
    const castles: Castle[] = [
      makeCastle(10, "Karui", [999], {
        account: "Warlord#1",
        captured: "2026-12-13T00:00:00Z",
        commanders: 50,
        relativeStrength: 0.8,
      }),
      makeCastle(11, "Karui", [], {
        account: "Warlord#1",
        captured: "2026-12-16T00:00:00Z",
        commanders: 30,
        relativeStrength: 0.4,
      }),
      makeCastle(12, "Ezomyte", [13], {
        account: "Scout#2",
        captured: "2026-12-14T00:00:00Z",
        commanders: 0,
        relativeStrength: 0,
      }),
      makeCastle(13, "Maraketh", [12], {
        account: "Nomad#3",
        captured: "2026-12-16T12:00:00Z",
        commanders: 10,
        relativeStrength: 0.2,
      }),
    ];

    const edges = buildUniqueEdges(castles);
    expect(edges).toHaveLength(1);

    const chokepoints = computeChokepoints(castles);
    expect(chokepoints.every((c) => Number.isFinite(c.betweenness))).toBe(true);

    const targets = computeSoftTargets(castles, "Maraketh");
    expect(targets).toHaveLength(1);
    expect(Number.isFinite(targets[0].vulnerabilityScore)).toBe(true);

    const longest = computeLongestHeld(castles, Date.parse("2026-12-17T00:00:00Z"));
    expect(longest[0].castle.index).toBe(10);
    expect(longest[0].heldMs).toBe(4 * 24 * 3600 * 1000);

    const holdings = computeAccountHoldings(castles);
    expect(holdings[0].account).toBe("Warlord#1");
    expect(holdings[0].castles).toBe(2);
    expect(holdings[0].totalCommanders).toBe(80);
  });

  it("buckets live capture activity chronologically and sorts recent captures newest-first", () => {
    const castles: Castle[] = [
      makeCastle(1, "Ezomyte", [], { captured: "2026-12-14T02:00:00Z" }),
      makeCastle(2, "Maraketh", [], { captured: "2026-12-14T04:00:00Z" }),
      makeCastle(3, "Karui", [], { captured: "2026-12-16T20:00:00Z" }),
      makeCastle(4, "Ezomyte", [], { captured: "2026-12-17T03:00:00Z" }),
    ];

    const recent = computeRecentCaptures(castles);
    expect(recent.map((c) => c.index)).toEqual([4, 3, 2, 1]);

    const buckets = computeCaptureActivityTimeline(castles, 8);
    expect(buckets.length).toBeGreaterThanOrEqual(2);
    const totalCount = buckets.reduce((acc, b) => acc + b.Ezomyte + b.Maraketh + b.Karui, 0);
    expect(totalCount).toBe(4);
    expect(buckets[buckets.length - 1].cumEzomyte).toBe(2);
    expect(buckets[buckets.length - 1].cumMaraketh).toBe(1);
    expect(buckets[buckets.length - 1].cumKarui).toBe(1);
  });
});
