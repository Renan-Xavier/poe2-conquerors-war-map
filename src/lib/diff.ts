import type {
  CompactCastleTuple,
  Faction,
  HistoryStats,
  TimelapseFrame,
  WarEvent,
  WarSnapshot,
} from "./types";

export const MAX_EVENTS = 500;
export const MAX_TIMELAPSE_FRAMES = 720;
export const MAX_TIMELINE_POINTS = 1440;

const FACTION_TO_CODE: Record<Faction, number> = {
  Ezomyte: 0,
  Maraketh: 1,
  Karui: 2,
  Unknown: 3,
};

const CODE_TO_FACTION: Faction[] = ["Ezomyte", "Maraketh", "Karui", "Unknown"];

export function createEmptyStats(): HistoryStats {
  return {
    heatmap: {},
    topConquerors: {},
    factionTimeline: [],
    totalCapturesRecorded: 0,
  };
}

export function diffSnapshots(prev: WarSnapshot | null, next: WarSnapshot): WarEvent[] {
  if (!prev) return [];

  const prevByIndex = new Map(prev.castles.map((c) => [c.index, c]));
  const events: WarEvent[] = [];

  for (const curr of next.castles) {
    const old = prevByIndex.get(curr.index);

    const base = {
      timestamp: next.lastUpdate,
      league: next.league,
      castleIndex: curr.index,
      blockX: curr.blockX,
      blockY: curr.blockY,
      faction: curr.faction,
      account: curr.account,
      relativeStrength: curr.relativeStrength,
      commanders: curr.commanders,
    };

    if (!old) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:capture:${next.lastUpdate}`,
        type: "capture",
      });
      if (curr.flags.bloodMoon) {
        events.push({
          ...base,
          id: `${next.league}:${curr.index}:blood_moon_start:${next.lastUpdate}`,
          type: "blood_moon_start",
        });
      }
      if (curr.flags.underAttack) {
        events.push({
          ...base,
          id: `${next.league}:${curr.index}:under_attack_start:${next.lastUpdate}`,
          type: "under_attack_start",
        });
      }
      continue;
    }

    const capturedChanged =
      old.faction !== curr.faction ||
      old.account !== curr.account ||
      old.captured !== curr.captured;

    if (capturedChanged) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:capture:${next.lastUpdate}`,
        type: "capture",
        previousFaction: old.faction,
        previousAccount: old.account,
      });
    }

    if (!old.flags.bloodMoon && curr.flags.bloodMoon) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:blood_moon_start:${next.lastUpdate}`,
        type: "blood_moon_start",
      });
    } else if (old.flags.bloodMoon && !curr.flags.bloodMoon) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:blood_moon_end:${next.lastUpdate}`,
        type: "blood_moon_end",
      });
    }

    if (!old.flags.underAttack && curr.flags.underAttack) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:under_attack_start:${next.lastUpdate}`,
        type: "under_attack_start",
      });
    } else if (old.flags.underAttack && !curr.flags.underAttack) {
      events.push({
        ...base,
        id: `${next.league}:${curr.index}:under_attack_end:${next.lastUpdate}`,
        type: "under_attack_end",
      });
    }
  }

  return events;
}

export function encodeTimelapseFrame(snapshot: WarSnapshot): TimelapseFrame {
  let ez = 0;
  let ma = 0;
  let ka = 0;

  const castles: CompactCastleTuple[] = snapshot.castles.map((c) => {
    if (c.faction === "Ezomyte") ez += 1;
    else if (c.faction === "Maraketh") ma += 1;
    else if (c.faction === "Karui") ka += 1;

    const flagsMask = (c.flags.bloodMoon ? 1 : 0) | (c.flags.underAttack ? 2 : 0);
    return [
      c.index,
      FACTION_TO_CODE[c.faction] ?? 3,
      Math.round(c.relativeStrength * 100),
      c.commanders,
      flagsMask,
    ];
  });

  return {
    t: snapshot.lastUpdate,
    counts: [ez, ma, ka],
    castles,
  };
}

export function decodeTimelapseFrame(frame: TimelapseFrame): Array<{
  index: number;
  faction: Faction;
  relativeStrength: number;
  commanders: number;
  bloodMoon: boolean;
  underAttack: boolean;
}> {
  return frame.castles.map(([index, factionCode, strengthPct, commanders, flagsMask]) => ({
    index,
    faction: CODE_TO_FACTION[factionCode] ?? "Unknown",
    relativeStrength: Math.round(strengthPct) / 100,
    commanders,
    bloodMoon: (flagsMask & 1) === 1,
    underAttack: (flagsMask & 2) === 2,
  }));
}

export function updateHistoryState(
  current: {
    events: WarEvent[];
    timelapse: TimelapseFrame[];
    stats: HistoryStats;
  },
  prevSnapshot: WarSnapshot | null,
  nextSnapshot: WarSnapshot
): {
  events: WarEvent[];
  timelapse: TimelapseFrame[];
  stats: HistoryStats;
  newEvents: WarEvent[];
  changed: boolean;
} {
  const newEvents = diffSnapshots(prevSnapshot, nextSnapshot);
  const lastFrame = current.timelapse[current.timelapse.length - 1];
  const isNewTimestamp = !lastFrame || lastFrame.t !== nextSnapshot.lastUpdate;

  if (!isNewTimestamp && newEvents.length === 0) {
    return {
      events: current.events,
      timelapse: current.timelapse,
      stats: current.stats,
      newEvents: [],
      changed: false,
    };
  }

  const events = [...newEvents, ...current.events].slice(0, MAX_EVENTS);
  const frame = encodeTimelapseFrame(nextSnapshot);
  const timelapse = isNewTimestamp
    ? [...current.timelapse, frame].slice(-MAX_TIMELAPSE_FRAMES)
    : current.timelapse;

  const heatmap = { ...current.stats.heatmap };
  const topConquerors = { ...current.stats.topConquerors };
  let totalCapturesRecorded = current.stats.totalCapturesRecorded;

  for (const ev of newEvents) {
    if (ev.type === "capture") {
      const idxKey = String(ev.castleIndex);
      const prevHeat = Object.hasOwn(heatmap, idxKey) ? heatmap[idxKey] : 0;
      heatmap[idxKey] = prevHeat + 1;
      if (ev.account && ev.account !== "Unclaimed") {
        const prevCount = Object.hasOwn(topConquerors, ev.account) ? topConquerors[ev.account] : 0;
        topConquerors[ev.account] = prevCount + 1;
      }
      totalCapturesRecorded += 1;
    }
  }

  const factionTimeline = isNewTimestamp
    ? [
        ...current.stats.factionTimeline,
        {
          t: nextSnapshot.lastUpdate,
          Ezomyte: frame.counts[0],
          Maraketh: frame.counts[1],
          Karui: frame.counts[2],
        },
      ].slice(-MAX_TIMELINE_POINTS)
    : current.stats.factionTimeline;

  return {
    events,
    timelapse,
    stats: {
      heatmap,
      topConquerors,
      factionTimeline,
      totalCapturesRecorded,
    },
    newEvents,
    changed: true,
  };
}
