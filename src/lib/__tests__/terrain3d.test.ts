import { describe, expect, it } from "vitest";
import {
  buildPathCurvePoints,
  computeCastleWorldPositions,
  createBiomeField,
  generateSceneryProps,
  sampleTerrainPoint,
  WORLD_SIZE,
} from "../terrain3d";
import type { Castle, Faction } from "../types";

function makeCastle(
  index: number,
  blockX: number,
  blockY: number,
  faction: Faction,
  adjacentIndices: number[] = []
): Castle {
  return {
    index,
    blockX,
    blockY,
    captured: "2026-12-16T00:00:00Z",
    faction,
    account: `Exile${index}#1000`,
    relativeStrength: 0.6,
    commanders: 25,
    adjacentIndices,
    flags: { bloodMoon: false, underAttack: false, rawKeys: [] },
  };
}

describe("terrain3d deterministic world engine", () => {
  const sampleCastles: Castle[] = [
    makeCastle(0, -10, 10, "Ezomyte", [1]),
    makeCastle(1, 0, 0, "Maraketh", [0, 2]),
    makeCastle(2, 10, -10, "Karui", [1]),
  ];

  it("projects castles into bounded world coordinates with finite elevation above water", () => {
    const field = createBiomeField(sampleCastles);
    const placed = computeCastleWorldPositions(sampleCastles, field);

    expect(placed).toHaveLength(3);
    for (const p of placed) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_SIZE * 0.45);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_SIZE * 0.45);
      expect(Number.isFinite(p.y)).toBe(true);
      // Every castle sits solidly on dry land above water plane (y = 0)
      expect(p.y).toBeGreaterThan(0.45);
    }
  });

  it("produces deterministic terrain samples and distinct biome colors near each faction", () => {
    const field = createBiomeField(sampleCastles);
    const placed = computeCastleWorldPositions(sampleCastles, field);

    const ezSampleA = sampleTerrainPoint(placed[0].x, placed[0].z, field);
    const ezSampleB = sampleTerrainPoint(placed[0].x, placed[0].z, field);
    expect(ezSampleA).toEqual(ezSampleB);

    const maSample = sampleTerrainPoint(placed[1].x, placed[1].z, field);
    // Maraketh desert ground should be brighter/sandier (higher red channel) than dark mossy Ezomyte
    expect(maSample.color[0]).toBeGreaterThan(ezSampleA.color[0]);
  });

  it("builds elevated dashed path points following terrain without NaN", () => {
    const field = createBiomeField(sampleCastles);
    const placed = computeCastleWorldPositions(sampleCastles, field);
    const pts = buildPathCurvePoints(placed[0], placed[1], field, 12);

    expect(pts).toHaveLength(13);
    expect(pts.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z))).toBe(true);
    // Path floats slightly above the ground surface
    const mid = pts[6];
    const groundAtMid = sampleTerrainPoint(mid.x, mid.z, field).height;
    expect(mid.y).toBeGreaterThan(groundAtMid);
  });

  it("places forest trees and mountain peaks deterministically outside castle footprints", () => {
    const field = createBiomeField(sampleCastles);
    const placed = computeCastleWorldPositions(sampleCastles, field);
    const props = generateSceneryProps(placed, field);

    expect(props.trees.length).toBeGreaterThan(20);
    expect(props.mountains.length).toBeGreaterThan(5);
    for (const tree of props.trees) {
      for (const c of placed) {
        const dist = Math.hypot(tree.x - c.x, tree.z - c.z);
        expect(dist).toBeGreaterThan(3.0);
      }
    }
  });
});
