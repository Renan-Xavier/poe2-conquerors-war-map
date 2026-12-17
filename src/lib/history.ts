import { readFile } from "node:fs/promises";
import path from "node:path";
import { createEmptyStats } from "./diff";
import type { HistoryBundle, HistoryStats, LeagueSlug, TimelapseFrame, WarEvent, WarSnapshot } from "./types";

function getRemoteBaseUrl(): string | null {
  const explicit = process.env.GITHUB_DATA_RAW_BASE?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const repo =
    process.env.GITHUB_REPO?.trim() ||
    (process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
      ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`
      : "");

  if (repo && repo.includes("/")) {
    return `https://raw.githubusercontent.com/${repo}/data`;
  }
  return null;
}

async function readJsonFromSource<T>(relativePath: string): Promise<T | null> {
  const remoteBase = getRemoteBaseUrl();
  if (remoteBase) {
    try {
      const res = await fetch(`${remoteBase}/${relativePath}`, {
        signal: AbortSignal.timeout(5000),
        next: { revalidate: 300 },
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      // Fall through to local file check
    }
  }

  try {
    const localPath = path.join(process.cwd(), "data", relativePath);
    const raw = await readFile(localPath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function loadFallbackLatestSnapshot(slug: LeagueSlug): Promise<WarSnapshot | null> {
  return readJsonFromSource<WarSnapshot>(`${slug}/latest.json`);
}

export function sanitizeHistoryStats(raw: unknown): HistoryStats {
  const empty = createEmptyStats();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return empty;
  }
  const obj = raw as Partial<HistoryStats>;
  return {
    heatmap:
      obj.heatmap && typeof obj.heatmap === "object" && !Array.isArray(obj.heatmap)
        ? obj.heatmap
        : empty.heatmap,
    topConquerors:
      obj.topConquerors && typeof obj.topConquerors === "object" && !Array.isArray(obj.topConquerors)
        ? obj.topConquerors
        : empty.topConquerors,
    factionTimeline: Array.isArray(obj.factionTimeline) ? obj.factionTimeline : empty.factionTimeline,
    totalCapturesRecorded:
      typeof obj.totalCapturesRecorded === "number" && Number.isFinite(obj.totalCapturesRecorded)
        ? obj.totalCapturesRecorded
        : 0,
  };
}

export async function loadLeagueHistory(slug: LeagueSlug): Promise<HistoryBundle> {
  const [events, timelapse, stats] = await Promise.all([
    readJsonFromSource<WarEvent[]>(`${slug}/events.json`),
    readJsonFromSource<TimelapseFrame[]>(`${slug}/timelapse.json`),
    readJsonFromSource<unknown>(`${slug}/stats.json`),
  ]);

  const safeEvents = Array.isArray(events) ? events : [];
  const safeTimelapse = Array.isArray(timelapse) ? timelapse : [];
  const safeStats = sanitizeHistoryStats(stats);

  return {
    league: slug,
    hasHistory: safeTimelapse.length > 0 || safeEvents.length > 0,
    events: safeEvents,
    timelapse: safeTimelapse,
    stats: safeStats,
  };
}
