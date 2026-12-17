import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createEmptyStats, updateHistoryState } from "../src/lib/diff";
import { sendDiscordAlerts } from "../src/lib/discord";
import { LEAGUES, resolveLeague } from "../src/lib/leagues";
import { fetchLiveCastles } from "../src/lib/poe-api";
import type {
  HistoryStats,
  LeagueSlug,
  TimelapseFrame,
  WarEvent,
  WarEventType,
  WarSnapshot,
} from "../src/lib/types";

const DATA_DIR = path.resolve(process.cwd(), process.env.COLLECT_DATA_DIR || "data");

async function readJsonSafe<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseCsvEnv(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main() {
  const allNewEvents: WarEvent[] = [];
  let anyChanged = false;

  for (const league of LEAGUES) {
    const leagueDir = path.join(DATA_DIR, league.slug);
    await mkdir(leagueDir, { recursive: true });

    const latestPath = path.join(leagueDir, "latest.json");
    const eventsPath = path.join(leagueDir, "events.json");
    const timelapsePath = path.join(leagueDir, "timelapse.json");
    const statsPath = path.join(leagueDir, "stats.json");

    try {
      const { snapshot } = await fetchLiveCastles(league);
      const prevSnapshot = await readJsonSafe<WarSnapshot | null>(latestPath, null);
      const prevEvents = await readJsonSafe<WarEvent[]>(eventsPath, []);
      const prevTimelapse = await readJsonSafe<TimelapseFrame[]>(timelapsePath, []);
      const prevStats = await readJsonSafe<HistoryStats>(statsPath, createEmptyStats());

      const updated = updateHistoryState(
        { events: prevEvents, timelapse: prevTimelapse, stats: prevStats },
        prevSnapshot,
        snapshot
      );

      if (updated.changed || !prevSnapshot) {
        anyChanged = true;
        await Promise.all([
          writeFile(latestPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8"),
          writeFile(eventsPath, JSON.stringify(updated.events) + "\n", "utf8"),
          writeFile(timelapsePath, JSON.stringify(updated.timelapse) + "\n", "utf8"),
          writeFile(statsPath, JSON.stringify(updated.stats) + "\n", "utf8"),
        ]);
        allNewEvents.push(...updated.newEvents);
        console.log(
          `[${league.slug}] Updated snapshot (${snapshot.castles.length} castles, +${updated.newEvents.length} events, ${updated.timelapse.length} frames)`
        );
      } else {
        console.log(`[${league.slug}] No change since ${snapshot.lastUpdate}`);
      }
    } catch (err) {
      console.error(`[${league.slug}] Failed to collect:`, err);
    }
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim() ?? "";
  if (webhookUrl && allNewEvents.length > 0) {
    const rawLeagues = parseCsvEnv("DISCORD_LEAGUES");
    const parsedLeagues = rawLeagues
      .map((s) => resolveLeague(s)?.slug)
      .filter((s): s is LeagueSlug => Boolean(s));
    const leagues: LeagueSlug[] = parsedLeagues.length > 0 ? parsedLeagues : ["conquerors"];

    const rawEvents = parseCsvEnv("DISCORD_EVENTS");
    const eventTypes: WarEventType[] =
      rawEvents.length > 0
        ? (rawEvents as WarEventType[])
        : ["blood_moon_start", "under_attack_start", "capture"];

    const watchAccounts = parseCsvEnv("DISCORD_WATCH_ACCOUNTS");
    try {
      const res = await sendDiscordAlerts(allNewEvents, {
        webhookUrl,
        leagues,
        eventTypes,
        watchAccounts,
        publicAppUrl: process.env.PUBLIC_APP_URL,
      });
      console.log(`[discord] Sent ${res.sentEvents} alerts in ${res.sentBatches} batches.`);
    } catch (err) {
      console.error("[discord] Failed to dispatch webhook alerts (snapshots preserved):", err);
    }
  }

  console.log(`Collection complete. Changed=${anyChanged}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
