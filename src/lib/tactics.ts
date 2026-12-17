import type { Castle, Faction } from "./types";

export interface EdgeInfo {
  from: number;
  to: number;
  contested: boolean;
}

export interface TacticalTarget {
  castle: Castle;
  adjacentFriendlyCount: number;
  adjacentEnemyCount: number;
  vulnerabilityScore: number;
}

export interface ChokepointInfo {
  castle: Castle;
  isArticulation: boolean;
  betweenness: number;
  degree: number;
  factionCut: boolean;
}

export interface AccountHolding {
  account: string;
  faction: Faction;
  castles: number;
  totalCommanders: number;
  avgStrength: number;
  castleIndices: number[];
}

function buildAdjacencyMap(castles: Castle[]): {
  byIndex: Map<number, Castle>;
  adj: Map<number, number[]>;
} {
  const byIndex = new Map<number, Castle>(castles.map((c) => [c.index, c]));
  const adjSet = new Map<number, Set<number>>();
  for (const c of castles) {
    adjSet.set(c.index, new Set());
  }
  for (const c of castles) {
    const neighbors = adjSet.get(c.index)!;
    for (const n of c.adjacentIndices) {
      if (n !== c.index && byIndex.has(n)) {
        neighbors.add(n);
        adjSet.get(n)!.add(c.index);
      }
    }
  }
  const adj = new Map<number, number[]>();
  for (const [idx, set] of adjSet.entries()) {
    adj.set(idx, Array.from(set));
  }
  return { byIndex, adj };
}

export function buildUniqueEdges(castles: Castle[]): EdgeInfo[] {
  const { byIndex, adj } = buildAdjacencyMap(castles);
  const edges: EdgeInfo[] = [];
  const seen = new Set<string>();

  for (const [u, neighbors] of adj.entries()) {
    const cu = byIndex.get(u)!;
    for (const v of neighbors) {
      const a = Math.min(u, v);
      const b = Math.max(u, v);
      const key = `${a}:${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cv = byIndex.get(v)!;
      edges.push({
        from: a,
        to: b,
        contested: cu.faction !== cv.faction,
      });
    }
  }
  return edges;
}

export function getFrontlineIndices(castles: Castle[]): Set<number> {
  const { byIndex, adj } = buildAdjacencyMap(castles);
  const frontline = new Set<number>();

  for (const [u, neighbors] of adj.entries()) {
    const cu = byIndex.get(u)!;
    for (const v of neighbors) {
      const cv = byIndex.get(v)!;
      if (cu.faction !== cv.faction) {
        frontline.add(u);
        break;
      }
    }
  }
  return frontline;
}

function scoreVulnerability(
  castle: Castle,
  maxCommanders: number,
  opposingNeighbors: number
): number {
  const normCmd = maxCommanders > 0 ? Math.min(1, castle.commanders / maxCommanders) : 0;
  const baseWeakness = (1 - castle.relativeStrength) * 65 + (1 - normCmd) * 35;
  const exposureBonus = Math.min(20, opposingNeighbors * 4);
  const flagBonus = (castle.flags.underAttack ? 8 : 0) + (castle.flags.bloodMoon ? 5 : 0);
  return Math.round((baseWeakness + exposureBonus + flagBonus) * 10) / 10;
}

export function computeSoftTargets(castles: Castle[], perspective: Faction): TacticalTarget[] {
  const { byIndex, adj } = buildAdjacencyMap(castles);
  const maxCommanders = castles.reduce((m, c) => Math.max(m, c.commanders), 0);
  const targets: TacticalTarget[] = [];

  for (const c of castles) {
    if (c.faction === perspective) continue;
    const neighbors = adj.get(c.index) ?? [];
    let adjacentFriendlyCount = 0;
    let adjacentEnemyCount = 0;

    for (const n of neighbors) {
      const nc = byIndex.get(n)!;
      if (nc.faction === perspective) {
        adjacentFriendlyCount += 1;
      } else if (nc.faction === c.faction) {
        adjacentEnemyCount += 1;
      }
    }

    if (adjacentFriendlyCount === 0) continue;

    targets.push({
      castle: c,
      adjacentFriendlyCount,
      adjacentEnemyCount,
      vulnerabilityScore: scoreVulnerability(c, maxCommanders, adjacentFriendlyCount),
    });
  }

  return targets.sort((a, b) => b.vulnerabilityScore - a.vulnerabilityScore);
}

export function computeVulnerableDefenses(castles: Castle[], perspective: Faction): TacticalTarget[] {
  const { byIndex, adj } = buildAdjacencyMap(castles);
  const maxCommanders = castles.reduce((m, c) => Math.max(m, c.commanders), 0);
  const vulnerable: TacticalTarget[] = [];

  for (const c of castles) {
    if (c.faction !== perspective) continue;
    const neighbors = adj.get(c.index) ?? [];
    let adjacentFriendlyCount = 0;
    let adjacentEnemyCount = 0;

    for (const n of neighbors) {
      const nc = byIndex.get(n)!;
      if (nc.faction === perspective) {
        adjacentFriendlyCount += 1;
      } else {
        adjacentEnemyCount += 1;
      }
    }

    if (adjacentEnemyCount === 0) continue;

    vulnerable.push({
      castle: c,
      adjacentFriendlyCount,
      adjacentEnemyCount,
      vulnerabilityScore: scoreVulnerability(c, maxCommanders, adjacentEnemyCount),
    });
  }

  return vulnerable.sort((a, b) => b.vulnerabilityScore - a.vulnerabilityScore);
}

function findArticulationPoints(nodes: number[], adj: Map<number, number[]>): Set<number> {
  const disc = new Map<number, number>();
  const low = new Map<number, number>();
  const parent = new Map<number, number | null>();
  const articulation = new Set<number>();
  let timer = 0;

  const dfs = (u: number) => {
    disc.set(u, timer);
    low.set(u, timer);
    timer += 1;
    let childCount = 0;

    for (const v of adj.get(u) ?? []) {
      if (!disc.has(v)) {
        childCount += 1;
        parent.set(v, u);
        dfs(v);
        low.set(u, Math.min(low.get(u)!, low.get(v)!));
        if (parent.get(u) === null && childCount > 1) {
          articulation.add(u);
        }
        if (parent.get(u) !== null && low.get(v)! >= disc.get(u)!) {
          articulation.add(u);
        }
      } else if (v !== parent.get(u)) {
        low.set(u, Math.min(low.get(u)!, disc.get(v)!));
      }
    }
  };

  for (const node of nodes) {
    if (!disc.has(node)) {
      parent.set(node, null);
      dfs(node);
    }
  }

  return articulation;
}

function computeBetweennessCentrality(nodes: number[], adj: Map<number, number[]>): Map<number, number> {
  const cb = new Map<number, number>(nodes.map((n) => [n, 0]));

  for (const s of nodes) {
    const stack: number[] = [];
    const pred = new Map<number, number[]>(nodes.map((n) => [n, []]));
    const sigma = new Map<number, number>(nodes.map((n) => [n, 0]));
    const dist = new Map<number, number>(nodes.map((n) => [n, -1]));

    sigma.set(s, 1);
    dist.set(s, 0);
    const queue: number[] = [s];

    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      const dv = dist.get(v)!;
      for (const w of adj.get(v) ?? []) {
        if (dist.get(w)! < 0) {
          queue.push(w);
          dist.set(w, dv + 1);
        }
        if (dist.get(w)! === dv + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<number, number>(nodes.map((n) => [n, 0]));
    while (stack.length > 0) {
      const w = stack.pop()!;
      const sigmaW = sigma.get(w)!;
      if (sigmaW > 0) {
        for (const v of pred.get(w)!) {
          const contribution = (sigma.get(v)! / sigmaW) * (1 + delta.get(w)!);
          delta.set(v, delta.get(v)! + contribution);
        }
      }
      if (w !== s) {
        cb.set(w, cb.get(w)! + delta.get(w)!);
      }
    }
  }

  // Undirected graph normalization: divide by 2
  const denom = nodes.length > 2 ? ((nodes.length - 1) * (nodes.length - 2)) / 2 : 1;
  for (const n of nodes) {
    const raw = cb.get(n)! / 2;
    cb.set(n, Math.round((raw / denom) * 1000) / 1000);
  }
  return cb;
}

export function computeChokepoints(castles: Castle[], perspective?: Faction): ChokepointInfo[] {
  const { adj } = buildAdjacencyMap(castles);
  const allNodes = castles.map((c) => c.index);
  const globalArticulations = findArticulationPoints(allNodes, adj);
  const betweenness = computeBetweennessCentrality(allNodes, adj);

  // Also check articulation points within each faction's own territory subgraph
  const factionCuts = new Set<number>();
  const factions: Faction[] = ["Ezomyte", "Maraketh", "Karui"];
  for (const faction of factions) {
    const fCastles = castles.filter((c) => c.faction === faction);
    const { adj: fAdj } = buildAdjacencyMap(fCastles);
    for (const cut of findArticulationPoints(
      fCastles.map((c) => c.index),
      fAdj
    )) {
      factionCuts.add(cut);
    }
  }

  const list = castles
    .filter((c) => !perspective || c.faction === perspective)
    .map((c) => ({
      castle: c,
      isArticulation: globalArticulations.has(c.index),
      betweenness: betweenness.get(c.index) ?? 0,
      degree: (adj.get(c.index) ?? []).length,
      factionCut: factionCuts.has(c.index),
    }));

  return list.sort((a, b) => {
    const aScore = (a.isArticulation ? 1.5 : 0) + (a.factionCut ? 0.5 : 0) + a.betweenness * 10;
    const bScore = (b.isArticulation ? 1.5 : 0) + (b.factionCut ? 0.5 : 0) + b.betweenness * 10;
    if (bScore !== aScore) return bScore - aScore;
    return b.degree - a.degree;
  });
}

export function computeLongestHeld(
  castles: Castle[],
  nowMs: number = Date.now()
): Array<{ castle: Castle; heldMs: number }> {
  return castles
    .map((castle) => {
      const capturedMs = Date.parse(castle.captured);
      const heldMs = Number.isFinite(capturedMs) ? Math.max(0, nowMs - capturedMs) : 0;
      return { castle, heldMs };
    })
    .sort((a, b) => b.heldMs - a.heldMs);
}

export function computeAccountHoldings(castles: Castle[]): AccountHolding[] {
  const byAccount = new Map<
    string,
    {
      account: string;
      faction: Faction;
      castles: number;
      totalCommanders: number;
      strengthSum: number;
      castleIndices: number[];
    }
  >();

  for (const c of castles) {
    const key = c.account.toLowerCase();
    const existing = byAccount.get(key);
    if (existing) {
      existing.castles += 1;
      existing.totalCommanders += c.commanders;
      existing.strengthSum += c.relativeStrength;
      existing.castleIndices.push(c.index);
    } else {
      byAccount.set(key, {
        account: c.account,
        faction: c.faction,
        castles: 1,
        totalCommanders: c.commanders,
        strengthSum: c.relativeStrength,
        castleIndices: [c.index],
      });
    }
  }

  return Array.from(byAccount.values())
    .map((entry) => ({
      account: entry.account,
      faction: entry.faction,
      castles: entry.castles,
      totalCommanders: entry.totalCommanders,
      avgStrength: Math.round((entry.strengthSum / entry.castles) * 1000) / 1000,
      castleIndices: entry.castleIndices,
    }))
    .sort((a, b) => {
      if (b.castles !== a.castles) return b.castles - a.castles;
      return b.totalCommanders - a.totalCommanders;
    });
}

export interface CaptureActivityBucket {
  startIso: string;
  label: string;
  Ezomyte: number;
  Maraketh: number;
  Karui: number;
  cumEzomyte: number;
  cumMaraketh: number;
  cumKarui: number;
}

export function computeRecentCaptures(castles: Castle[]): Castle[] {
  return [...castles].sort((a, b) => {
    const ta = Date.parse(a.captured);
    const tb = Date.parse(b.captured);
    const va = Number.isFinite(ta) ? ta : 0;
    const vb = Number.isFinite(tb) ? tb : 0;
    return vb - va;
  });
}

export function computeCaptureActivityTimeline(
  castles: Castle[],
  bucketCount = 12
): CaptureActivityBucket[] {
  const dated = castles
    .map((c) => ({ castle: c, ts: Date.parse(c.captured) }))
    .filter((item) => Number.isFinite(item.ts))
    .sort((a, b) => a.ts - b.ts);

  if (dated.length === 0) return [];

  const minTs = dated[0].ts;
  const maxTs = dated[dated.length - 1].ts;
  const span = Math.max(3600 * 1000, maxTs - minTs);
  const count = Math.max(2, Math.min(bucketCount, dated.length));
  const step = span / count;

  const rawBuckets = Array.from({ length: count }, (_, i) => {
    const startMs = minTs + i * step;
    const d = new Date(startMs);
    const label = `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}h`;
    return {
      startIso: d.toISOString(),
      label,
      Ezomyte: 0,
      Maraketh: 0,
      Karui: 0,
      cumEzomyte: 0,
      cumMaraketh: 0,
      cumKarui: 0,
    };
  });

  for (const { castle, ts } of dated) {
    const idx = Math.min(count - 1, Math.max(0, Math.floor((ts - minTs) / step)));
    if (castle.faction === "Ezomyte") rawBuckets[idx].Ezomyte += 1;
    else if (castle.faction === "Maraketh") rawBuckets[idx].Maraketh += 1;
    else if (castle.faction === "Karui") rawBuckets[idx].Karui += 1;
  }

  let cEz = 0;
  let cMa = 0;
  let cKa = 0;
  for (const b of rawBuckets) {
    cEz += b.Ezomyte;
    cMa += b.Maraketh;
    cKa += b.Karui;
    b.cumEzomyte = cEz;
    b.cumMaraketh = cMa;
    b.cumKarui = cKa;
  }

  return rawBuckets;
}
