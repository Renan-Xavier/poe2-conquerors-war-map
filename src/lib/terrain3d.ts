import type { Castle, Faction } from "./types";

export const WORLD_SIZE = 150;
export const WATER_LEVEL = 0.0;

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

export interface PlacedCastle extends WorldPoint {
  castle: Castle;
}

export interface BiomeSeed {
  x: number;
  z: number;
  faction: Faction;
  index: number;
}

export interface BiomeField {
  seeds: BiomeSeed[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface TerrainSample {
  height: number;
  color: [number, number, number]; // linear-ish sRGB 0..1
  ezomyteWeight: number;
  marakethWeight: number;
  karuiWeight: number;
}

export interface SceneryProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tint: number;
}

export interface SceneryBundle {
  trees: SceneryProp[];
  mountains: SceneryProp[];
  rocks: SceneryProp[];
}

function hash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return value / norm;
}

function projectBlockToXZ(
  blockX: number,
  blockY: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): { x: number; z: number } {
  const spanX = Math.max(4, bounds.maxX - bounds.minX);
  const spanY = Math.max(4, bounds.maxY - bounds.minY);
  const spread = WORLD_SIZE * 0.76; // [-57, +57]
  const nx = (blockX - bounds.minX) / spanX - 0.5;
  const ny = (blockY - bounds.minY) / spanY - 0.5;
  return {
    x: nx * spread,
    z: -ny * spread, // +blockY is north (-z)
  };
}

export function createBiomeField(castles: Castle[]): BiomeField {
  if (castles.length === 0) {
    return { seeds: [], minX: -10, maxX: 10, minY: -10, maxY: 10 };
  }
  const xs = castles.map((c) => c.blockX);
  const ys = castles.map((c) => c.blockY);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const seeds: BiomeSeed[] = castles.map((c) => {
    const { x, z } = projectBlockToXZ(c.blockX, c.blockY, { minX, maxX, minY, maxY });
    return { x, z, faction: c.faction, index: c.index };
  });

  return { seeds, minX, maxX, minY, maxY };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function mixColor(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Palette matched closely to PoE2 Conquerors of Wraeclast Atlas screenshots
const COLOR_PINE_GRASS: [number, number, number] = [0.16, 0.23, 0.13];
const COLOR_DARK_MOSS: [number, number, number] = [0.11, 0.16, 0.1];
const COLOR_DESERT_SAND: [number, number, number] = [0.58, 0.52, 0.41];
const COLOR_DESERT_SHADE: [number, number, number] = [0.4, 0.35, 0.27];
const COLOR_KARUI_ISLE: [number, number, number] = [0.18, 0.27, 0.14];
const COLOR_SHORE_SAND: [number, number, number] = [0.54, 0.52, 0.43];
const COLOR_DEEP_SEA_BED: [number, number, number] = [0.04, 0.13, 0.16];
const COLOR_CLIFF_ROCK: [number, number, number] = [0.24, 0.26, 0.28];
const COLOR_SNOW_PEAK: [number, number, number] = [0.76, 0.8, 0.84];

export function sampleTerrainPoint(x: number, z: number, field: BiomeField): TerrainSample {
  let ez = 0.001;
  let ma = 0.001;
  let ka = 0.001;
  let castleMound = 0;

  for (const s of field.seeds) {
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    const w = 1 / (d2 + 18);
    if (s.faction === "Ezomyte") ez += w;
    else if (s.faction === "Maraketh") ma += w;
    else if (s.faction === "Karui") ka += w;
    else ez += w * 0.5;

    // Gentle rocky promontory under each castle so fortresses always sit above water
    if (d2 < 64) {
      const m = Math.exp(-d2 / 14.5) * 2.15;
      if (m > castleMound) castleMound = m;
    }
  }

  const totalW = ez + ma + ka;
  const ezomyteWeight = ez / totalW;
  const marakethWeight = ma / totalW;
  const karuiWeight = ka / totalW;

  const macro = fbm2D(x * 0.038 + 11.3, z * 0.038 - 7.1, 4);
  const detail = fbm2D(x * 0.13 - 4.2, z * 0.13 + 9.7, 3);
  const ridge = 1 - Math.abs(fbm2D(x * 0.055 + 3.1, z * 0.055 + 2.4, 3) * 2 - 1);

  // Outer perimeter rim rises into dramatic mountain range on north/west & sea bays on south/east
  const edgeDist = Math.max(Math.abs(x), Math.abs(z)) / (WORLD_SIZE * 0.5);
  const rimFactor = Math.max(0, (edgeDist - 0.72) / 0.28);
  const northWestRim = x - z < 15 ? 1 : 0.2;
  const rimMountains = rimFactor * rimFactor * (4.2 + ridge * 4.5) * (0.4 + 0.6 * northWestRim);

  // Biome-specific base heights:
  // Ezomyte: rugged forested hills + mountain outcrops
  const ezHeight = 0.65 + (macro - 0.35) * 3.1 + Math.pow(ridge, 3) * 2.6;
  // Maraketh: sweeping sunlit desert dunes
  const duneWave = Math.sin(x * 0.22 + z * 0.14 + macro * 4.0) * 0.38;
  const maHeight = 0.85 + (macro - 0.4) * 2.0 + duneWave;
  // Karui: emerald islands surrounded by coastal bays (dips below water = 0 between castles)
  const kaHeight = -0.75 + (macro - 0.42) * 3.8 + detail * 0.65;

  let height =
    ezHeight * ezomyteWeight +
    maHeight * marakethWeight +
    kaHeight * karuiWeight +
    (detail - 0.5) * 0.55 +
    rimMountains;

  // Lift castle mound smoothly so every castle base is at least y >= 1.15
  if (castleMound > 0.01) {
    height = Math.max(height, 0.75) + castleMound * 0.55;
  }

  // Blend biome ground colors
  const ezBase = mixColor(COLOR_DARK_MOSS, COLOR_PINE_GRASS, detail);
  const maBase = mixColor(COLOR_DESERT_SHADE, COLOR_DESERT_SAND, 0.45 + duneWave * 0.85);
  const kaBase = mixColor(COLOR_DARK_MOSS, COLOR_KARUI_ISLE, detail);

  let color: [number, number, number] = [
    ezBase[0] * ezomyteWeight + maBase[0] * marakethWeight + kaBase[0] * karuiWeight,
    ezBase[1] * ezomyteWeight + maBase[1] * marakethWeight + kaBase[1] * karuiWeight,
    ezBase[2] * ezomyteWeight + maBase[2] * marakethWeight + kaBase[2] * karuiWeight,
  ];

  // Coastal pale sandy beach transition right around water level (matches PoE2 island screenshot)
  if (height < 0.32 && height > -0.35) {
    const shoreT = 1 - Math.abs(height - 0.02) / 0.36;
    color = mixColor(color, COLOR_SHORE_SAND, shoreT * 0.78);
  } else if (height <= -0.35) {
    const seaT = Math.min(1, (-height - 0.35) / 1.2);
    color = mixColor(COLOR_SHORE_SAND, COLOR_DEEP_SEA_BED, seaT);
  }

  // Craggy cliff slate and snow-capped ridges on elevated mountains
  if (height > 2.8) {
    const rockT = Math.min(1, (height - 2.8) / 1.8);
    color = mixColor(color, COLOR_CLIFF_ROCK, rockT * 0.88);
  }
  if (height > 4.4) {
    const snowT = Math.min(1, (height - 4.4) / 1.8);
    color = mixColor(color, COLOR_SNOW_PEAK, snowT * 0.9);
  }

  return {
    height: Math.round(height * 1000) / 1000,
    color,
    ezomyteWeight,
    marakethWeight,
    karuiWeight,
  };
}

export function computeCastleWorldPositions(
  castles: Castle[],
  field: BiomeField
): PlacedCastle[] {
  return castles.map((castle) => {
    const { x, z } = projectBlockToXZ(castle.blockX, castle.blockY, field);
    const sample = sampleTerrainPoint(x, z, field);
    return {
      castle,
      x,
      y: Math.max(0.85, sample.height),
      z,
    };
  });
}

export function buildPathCurvePoints(
  from: WorldPoint,
  to: WorldPoint,
  field: BiomeField,
  segments = 16
): WorldPoint[] {
  const pts: WorldPoint[] = [];
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  // Subtle organic curve sideways like hand-drawn PoE2 Atlas routes
  const perpX = -dz / len;
  const perpZ = dx / len;
  const curveSign = ((Math.round(from.x + to.z) & 1) === 0 ? 1 : -1) * Math.min(2.2, len * 0.08);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const arch = Math.sin(t * Math.PI) * curveSign;
    const x = lerp(from.x, to.x, t) + perpX * arch;
    const z = lerp(from.z, to.z, t) + perpZ * arch;
    const ground = sampleTerrainPoint(x, z, field).height;
    const y = Math.max(WATER_LEVEL + 0.14, ground + 0.24);
    pts.push({ x, y, z });
  }
  return pts;
}

export function generateSceneryProps(
  placedCastles: PlacedCastle[],
  field: BiomeField
): SceneryBundle {
  const trees: SceneryProp[] = [];
  const mountains: SceneryProp[] = [];
  const rocks: SceneryProp[] = [];

  const half = WORLD_SIZE * 0.48;
  const isNearCastle = (x: number, z: number, minDist: number) => {
    for (const c of placedCastles) {
      if (Math.hypot(x - c.x, z - c.z) < minDist) return true;
    }
    return false;
  };

  // Deterministic grid + jitter for pine forests, mountain peaks, and boulders
  for (let gx = -24; gx <= 24; gx++) {
    for (let gz = -24; gz <= 24; gz++) {
      const h1 = hash2D(gx * 3.1, gz * 5.7);
      const h2 = hash2D(gx * 7.3 + 19, gz * 2.9 - 11);
      const h3 = hash2D(gx * 11.1 - 5, gz * 13.7 + 3);

      const x = (gx / 24) * half + (h1 - 0.5) * 2.8;
      const z = (gz / 24) * half + (h2 - 0.5) * 2.8;

      if (isNearCastle(x, z, 3.8)) continue;

      const sample = sampleTerrainPoint(x, z, field);

      // Jagged mountain spires on elevated ridges or outer edges
      if (sample.height > 3.1 && h3 > 0.35 && mountains.length < 110) {
        mountains.push({
          x,
          y: sample.height - 0.35,
          z,
          scale: 1.4 + h1 * 1.9,
          rotationY: h2 * Math.PI * 2,
          tint: h3,
        });
        continue;
      }

      // Dense dark pine trees on grassy Ezomyte/Karui terrain (avoid desert & water)
      const forestMask = fbm2D(x * 0.11 + 5.2, z * 0.11 - 3.4, 2);
      if (
        sample.height > 0.28 &&
        sample.height < 2.95 &&
        sample.marakethWeight < 0.52 &&
        forestMask > 0.44 &&
        trees.length < 460
      ) {
        trees.push({
          x,
          y: sample.height - 0.05,
          z,
          scale: 0.65 + h1 * 0.7,
          rotationY: h2 * Math.PI * 2,
          tint: h3,
        });
        continue;
      }

      // Coastal/desert rock outcrops
      if (sample.height > -0.05 && sample.height < 2.4 && h3 > 0.87 && rocks.length < 140) {
        rocks.push({
          x,
          y: sample.height - 0.08,
          z,
          scale: 0.45 + h1 * 0.8,
          rotationY: h2 * Math.PI * 2,
          tint: h3,
        });
      }
    }
  }

  return { trees, mountains, rocks };
}
