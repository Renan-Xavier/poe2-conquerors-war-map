import { describe, expect, it } from "vitest";
import {
  createEmptyStats,
  decodeTimelapseFrame,
  diffSnapshots,
  encodeTimelapseFrame,
  MAX_EVENTS,
  MAX_TIMELAPSE_FRAMES,
  updateHistoryState,
} from "../diff";
import type { Castle, WarSnapshot } from "../types";

function makeSnap(lastUpdate: string, castles: Castle[]): WarSnapshot {
  return {
    league: "conquerors",
    leagueApiName: "Conquerors of Wraeclast",
    lastUpdate,
    fetchedAt: lastUpdate,
    castles,
  };
}

function makeCastle(index: number, overrides: Partial<Castle> = {}): Castle {
  return {
    index,
    blockX: index,
    blockY: -index,
    captured: "2026-12-16T00:00:00Z",
    faction: "Ezomyte",
    account: "OwnerA#1111",
    relativeStrength: 0.74,
    commanders: 15,
    adjacentIndices: [],
    flags: { bloodMoon: false, underAttack: false, rawKeys: [] },
    ...overrides,
  };
}

describe("diff and timelapse engine", () => {
  it("seeds baseline cleanly on Day 1 without emitting fake capture events", () => {
    const next = makeSnap("2026-12-17T03:00:00Z", [
      makeCastle(0, { faction: "Ezomyte" }),
      makeCastle(1, { faction: "Maraketh" }),
    ]);

    expect(diffSnapshots(null, next)).toEqual([]);

    const res = updateHistoryState(
      { events: [], timelapse: [], stats: createEmptyStats() },
      null,
      next
    );
    expect(res.changed).toBe(true);
    expect(res.newEvents).toHaveLength(0);
    expect(res.timelapse).toHaveLength(1);
    expect(res.stats.factionTimeline).toHaveLength(1);
    expect(res.stats.factionTimeline[0]).toEqual({
      t: "2026-12-17T03:00:00Z",
      Ezomyte: 1,
      Maraketh: 1,
      Karui: 0,
    });
  });

  it("detects faction capture, owner capture, blood moon, and under attack transitions", () => {
    const prev = makeSnap("2026-12-17T03:00:00Z", [
      makeCastle(0, { faction: "Ezomyte", account: "Old#1" }),
      makeCastle(1, {
        faction: "Maraketh",
        account: "Hold#2",
        flags: { bloodMoon: true, underAttack: false, rawKeys: ["blood_moon"] },
      }),
    ]);

    const next = makeSnap("2026-12-17T03:05:00Z", [
      makeCastle(0, {
        faction: "Karui",
        account: "New#9",
        captured: "2026-12-17T03:04:00Z",
        flags: { bloodMoon: false, underAttack: true, rawKeys: ["under_attack"] },
      }),
      makeCastle(1, {
        faction: "Maraketh",
        account: "Hold#2",
        flags: { bloodMoon: false, underAttack: false, rawKeys: [] },
      }),
    ]);

    const events = diffSnapshots(prev, next);
    expect(events.map((e) => e.type).sort()).toEqual([
      "blood_moon_end",
      "capture",
      "under_attack_start",
    ]);

    const capture = events.find((e) => e.type === "capture")!;
    expect(capture.previousFaction).toBe("Ezomyte");
    expect(capture.faction).toBe("Karui");
    expect(capture.previousAccount).toBe("Old#1");
    expect(capture.account).toBe("New#9");
  });

  it("round-trips compact timelapse frames accurately", () => {
    const snap = makeSnap("2026-12-17T03:10:00Z", [
      makeCastle(0, {
        faction: "Ezomyte",
        relativeStrength: 0.746,
        commanders: 24,
        flags: { bloodMoon: true, underAttack: true, rawKeys: [] },
      }),
      makeCastle(5, {
        faction: "Karui",
        relativeStrength: 0.0,
        commanders: 0,
        flags: { bloodMoon: false, underAttack: true, rawKeys: [] },
      }),
    ]);

    const encoded = encodeTimelapseFrame(snap);
    expect(encoded.counts).toEqual([1, 0, 1]);

    const decoded = decodeTimelapseFrame(encoded);
    expect(decoded[0]).toEqual({
      index: 0,
      faction: "Ezomyte",
      relativeStrength: 0.75,
      commanders: 24,
      bloodMoon: true,
      underAttack: true,
    });
    expect(decoded[1]).toEqual({
      index: 5,
      faction: "Karui",
      relativeStrength: 0,
      commanders: 0,
      bloodMoon: false,
      underAttack: true,
    });
  });

  it("updates heatmap/topConquerors and enforces rolling caps", () => {
    const prev = makeSnap("2026-12-17T03:00:00Z", [makeCastle(4, { faction: "Ezomyte", account: "A#1" })]);
    const next = makeSnap("2026-12-17T03:05:00Z", [
      makeCastle(4, { faction: "Maraketh", account: "Conqueror#7", captured: "2026-12-17T03:04:00Z" }),
    ]);

    const seededEvents = Array.from({ length: MAX_EVENTS }, (_, i) => ({
      id: `old-${i}`,
      type: "capture" as const,
      timestamp: "2026-12-16T00:00:00Z",
      league: "conquerors" as const,
      castleIndex: 0,
      blockX: 0,
      blockY: 0,
      faction: "Ezomyte" as const,
      account: "Old#0",
      relativeStrength: 0.5,
      commanders: 1,
    }));

    const seededFrames = Array.from({ length: MAX_TIMELAPSE_FRAMES }, (_, i) => ({
      t: `2026-12-16T00:${String(i % 60).padStart(2, "0")}:00Z`,
      counts: [1, 0, 0] as [number, number, number],
      castles: [] as [number, number, number, number, number][],
    }));

    const updated = updateHistoryState(
      { events: seededEvents, timelapse: seededFrames, stats: createEmptyStats() },
      prev,
      next
    );

    expect(updated.events).toHaveLength(MAX_EVENTS);
    expect(updated.events[0].account).toBe("Conqueror#7");
    expect(updated.timelapse).toHaveLength(MAX_TIMELAPSE_FRAMES);
    expect(updated.stats.heatmap["4"]).toBe(1);
    expect(updated.stats.topConquerors["Conqueror#7"]).toBe(1);
    expect(updated.stats.totalCapturesRecorded).toBe(1);
  });

  it("emits capture and active flag events for newly discovered castles and avoids prototype pollution", () => {
    const prev = makeSnap("2026-12-17T03:00:00Z", [makeCastle(0, { faction: "Ezomyte" })]);
    const next = makeSnap("2026-12-17T03:05:00Z", [
      makeCastle(0, { faction: "Ezomyte" }),
      makeCastle(12, {
        faction: "Karui",
        account: "toString",
        flags: { bloodMoon: true, underAttack: false, rawKeys: ["blood_moon"] },
      }),
    ]);

    const events = diffSnapshots(prev, next);
    expect(events.map((e) => e.type).sort()).toEqual(["blood_moon_start", "capture"]);
    const cap = events.find((e) => e.type === "capture")!;
    expect(cap.previousFaction).toBeUndefined();
    expect(cap.previousAccount).toBeUndefined();

    const updated = updateHistoryState(
      { events: [], timelapse: [], stats: createEmptyStats() },
      prev,
      next
    );
    expect(updated.stats.topConquerors["toString"]).toBe(1);
    expect(updated.stats.heatmap["12"]).toBe(1);
  });
});
