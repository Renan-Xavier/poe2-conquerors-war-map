"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, Clock, Flame, History, Moon, Pause, Play, Swords, Trophy } from "lucide-react";
import { decodeTimelapseFrame } from "@/lib/diff";
import {
  computeAccountHoldings,
  computeCaptureActivityTimeline,
  computeLongestHeld,
  computeRecentCaptures,
} from "@/lib/tactics";
import { FACTION_THEME, formatDurationCompact, formatUtcTimestamp } from "@/lib/theme";
import type { Castle, HistoryBundle, WarEvent } from "@/lib/types";
import { WarMapCanvas } from "./WarMapCanvas";

interface TimelineRankingsProps {
  castles: Castle[];
  history: HistoryBundle | null;
  onFocusCastle: (index: number) => void;
}

function eventBadge(ev: WarEvent) {
  switch (ev.type) {
    case "blood_moon_start":
      return {
        label: "Blood Moon",
        cls: "border-red-500/50 bg-red-500/20 text-red-200",
        icon: <Moon className="h-3 w-3" />,
      };
    case "under_attack_start":
      return {
        label: "Siege",
        cls: "border-amber-500/50 bg-amber-500/20 text-amber-200",
        icon: <Flame className="h-3 w-3" />,
      };
    case "capture":
      return {
        label: "Captured",
        cls: "border-[#c89b3c]/50 bg-[#c89b3c]/20 text-[#f3d48a]",
        icon: <Swords className="h-3 w-3" />,
      };
    default:
      return {
        label: ev.type.replaceAll("_", " "),
        cls: "border-white/10 bg-white/5 text-[#9aa0ae]",
        icon: <History className="h-3 w-3" />,
      };
  }
}

export function TimelineRankings({ castles, history, onFocusCastle }: TimelineRankingsProps) {
  const frames = useMemo(() => history?.timelapse ?? [], [history]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 4 | 10>(1);

  useEffect(() => {
    setPlaying(false);
    setFrameIndex(0);
  }, [history?.league]);

  const clampedFrameIndex = Math.min(frameIndex, Math.max(0, frames.length - 1));

  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const ms = speed === 1 ? 850 : speed === 4 ? 260 : 110;
    const timer = setInterval(() => {
      setFrameIndex((prev) => Math.min(prev + 1, frames.length - 1));
    }, ms);
    return () => clearInterval(timer);
  }, [playing, speed, frames.length]);

  useEffect(() => {
    if (playing && frames.length > 0 && clampedFrameIndex >= frames.length - 1) {
      setPlaying(false);
    }
  }, [playing, clampedFrameIndex, frames.length]);

  const replayCastles = useMemo(() => {
    if (frames.length === 0) return castles;
    const frame = frames[clampedFrameIndex];
    if (!frame) return castles;
    const decoded = new Map(decodeTimelapseFrame(frame).map((d) => [d.index, d]));
    return castles.map((c) => {
      const snap = decoded.get(c.index);
      if (!snap) return c;
      return {
        ...c,
        faction: snap.faction,
        relativeStrength: snap.relativeStrength,
        commanders: snap.commanders,
        flags: {
          ...c.flags,
          bloodMoon: snap.bloodMoon,
          underAttack: snap.underAttack,
        },
      };
    });
  }, [castles, frames, clampedFrameIndex]);

  const activeFrame = frames[clampedFrameIndex] ?? null;

  const longestHeld = useMemo(() => computeLongestHeld(castles).slice(0, 10), [castles]);
  const topHoldings = useMemo(() => computeAccountHoldings(castles).slice(0, 10), [castles]);
  const recentCaptures = useMemo(() => computeRecentCaptures(castles).slice(0, 25), [castles]);
  const captureActivity = useMemo(
    () => computeCaptureActivityTimeline(castles, 12),
    [castles]
  );
  const maxBucketTotal = useMemo(
    () => Math.max(1, ...captureActivity.map((b) => b.Ezomyte + b.Maraketh + b.Karui)),
    [captureActivity]
  );

  const mostContested = useMemo(() => {
    const heatmap = history?.stats.heatmap ?? {};
    const byIndex = new Map(castles.map((c) => [c.index, c]));
    return Object.entries(heatmap)
      .map(([idx, count]) => ({ castle: byIndex.get(Number(idx)), index: Number(idx), count }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [castles, history]);

  const topHistoricalConquerors = useMemo(() => {
    const map = history?.stats.topConquerors ?? {};
    return Object.entries(map)
      .map(([account, captures]) => ({ account, captures }))
      .sort((a, b) => b.captures - a.captures)
      .slice(0, 10);
  }, [history]);

  // Build SVG stacked dominance chart paths
  const timelinePoints = useMemo(
    () => history?.stats.factionTimeline ?? [],
    [history]
  );
  const chartPaths = useMemo(() => {
    if (timelinePoints.length < 2) return null;
    const w = 600;
    const h = 140;
    const maxTotal = Math.max(
      1,
      ...timelinePoints.map((p) => p.Ezomyte + p.Maraketh + p.Karui)
    );
    const xAt = (i: number) => (i / (timelinePoints.length - 1)) * w;
    const yAt = (v: number) => h - (v / maxTotal) * h;

    const ezTop = timelinePoints.map((p, i) => `${xAt(i)},${yAt(p.Ezomyte)}`);
    const maTop = timelinePoints.map((p, i) => `${xAt(i)},${yAt(p.Ezomyte + p.Maraketh)}`);
    const kaTop = timelinePoints.map(
      (p, i) => `${xAt(i)},${yAt(p.Ezomyte + p.Maraketh + p.Karui)}`
    );

    const makeBand = (top: string[], bottom: string[]) =>
      `M ${top.join(" L ")} L ${[...bottom].reverse().join(" L ")} Z`;
    const baseline = timelinePoints.map((_, i) => `${xAt(i)},${h}`);

    return {
      ez: makeBand(ezTop, baseline),
      ma: makeBand(maTop, ezTop),
      ka: makeBand(kaTop, maTop),
    };
  }, [timelinePoints]);

  return (
    <div className="space-y-4">
      {/* Timelapse Player + Event Feed */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="poe-panel rounded-xl p-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#f2e7d0]">
                War Timelapse Replay
              </h2>
              <p className="text-xs text-[#9aa0ae]">
                {frames.length > 1
                  ? `${frames.length} snapshots captured • Frame ${clampedFrameIndex + 1}/${frames.length}`
                  : "GitHub Actions collector records a new snapshot every 5 minutes on the data branch."}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={frames.length <= 1}
                onClick={() => {
                  if (!playing && clampedFrameIndex >= frames.length - 1) {
                    setFrameIndex(0);
                  }
                  setPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c89b3c]/50 bg-[#c89b3c]/15 px-3 py-1.5 text-xs font-semibold text-[#f3d48a] hover:bg-[#c89b3c]/25 disabled:opacity-40"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "Pause" : "Play"}
              </button>

              {([1, 4, 10] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded-md px-2 py-1 font-mono-tech text-xs ${
                    speed === s
                      ? "bg-[#c89b3c] font-bold text-[#0a0b0e]"
                      : "border border-white/10 text-[#9aa0ae] hover:text-white"
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <WarMapCanvas
              castles={replayCastles}
              selectedCastleIndex={null}
              onSelectCastle={onFocusCastle}
              layerMode="factions"
              factionFilter="ALL"
              frontlineOnly={false}
              flagsOnly={false}
              searchQuery=""
              heightClass="h-[380px]"
            />
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="range"
              min={0}
              max={Math.max(0, frames.length - 1)}
              value={clampedFrameIndex}
              disabled={frames.length <= 1}
              onChange={(e) => {
                setPlaying(false);
                setFrameIndex(Number(e.target.value));
              }}
              className="w-full accent-[#c89b3c]"
            />
            <span className="shrink-0 font-mono-tech text-xs text-[#d6cebd]">
              {activeFrame ? formatUtcTimestamp(activeFrame.t) : "Live baseline"}
            </span>
          </div>

          {/* Conquest Wave Activity (derived directly from live GGG captured timestamps) */}
          <div className="mt-4 rounded-lg border border-white/8 bg-[#0c0e14] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-[#e6be6a]">
                  Conquest Activity Timeline (Live Capture Waves)
                </span>
                <span className="ml-2 text-[11px] text-[#8f96a6]">
                  When current strongholds were captured
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono-tech text-[10px] text-[#b4bac6]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-[#4ea8de]" /> Ezomyte
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-[#e09f3e]" /> Maraketh
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-[#d64545]" /> Karui
                </span>
              </div>
            </div>

            {captureActivity.length > 0 ? (
              <div>
                <div className="flex h-28 items-end gap-1.5 pt-2">
                  {captureActivity.map((bucket) => {
                    const total = bucket.Ezomyte + bucket.Maraketh + bucket.Karui;
                    const ezH = (bucket.Ezomyte / maxBucketTotal) * 100;
                    const maH = (bucket.Maraketh / maxBucketTotal) * 100;
                    const kaH = (bucket.Karui / maxBucketTotal) * 100;
                    return (
                      <div
                        key={bucket.startIso}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end"
                        title={`${bucket.label} UTC — Total: ${total} (Ezomyte ${bucket.Ezomyte}, Maraketh ${bucket.Maraketh}, Karui ${bucket.Karui})`}
                      >
                        <div className="flex h-full w-full flex-col justify-end overflow-hidden rounded-t bg-white/[0.03]">
                          {bucket.Karui > 0 && (
                            <div
                              style={{ height: `${kaH}%` }}
                              className="w-full bg-[#d64545]/90 transition-all"
                            />
                          )}
                          {bucket.Maraketh > 0 && (
                            <div
                              style={{ height: `${maH}%` }}
                              className="w-full bg-[#e09f3e]/90 transition-all"
                            />
                          )}
                          {bucket.Ezomyte > 0 && (
                            <div
                              style={{ height: `${ezH}%` }}
                              className="w-full bg-[#4ea8de]/90 transition-all"
                            />
                          )}
                        </div>
                        <span className="mt-1 font-mono-tech text-[9px] text-[#8f96a6]">
                          {total > 0 ? total : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1 flex items-center justify-between font-mono-tech text-[10px] text-[#8f96a6]">
                  <span>{captureActivity[0]?.label} UTC</span>
                  <span>
                    {captureActivity[Math.floor(captureActivity.length / 2)]?.label} UTC
                  </span>
                  <span>{captureActivity[captureActivity.length - 1]?.label} UTC</span>
                </div>
              </div>
            ) : (
              <div className="flex h-24 items-center justify-center text-xs text-[#8f96a6]">
                Waiting for castle capture timestamps...
              </div>
            )}
          </div>

          {/* Faction Dominance Chart (from 5-min Collector History) */}
          <div className="mt-3 rounded-lg border border-white/8 bg-[#0c0e14] p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#e6be6a]">
                Faction Territory Over Time (Collector Snapshots)
              </span>
              <span className="font-mono-tech text-[11px] text-[#9aa0ae]">
                {timelinePoints.length} snapshots
              </span>
            </div>
            {chartPaths ? (
              <div>
                <svg viewBox="0 0 600 140" className="h-28 w-full overflow-visible">
                  <path d={chartPaths.ez} fill="rgba(78, 168, 222, 0.72)" />
                  <path d={chartPaths.ma} fill="rgba(224, 159, 62, 0.72)" />
                  <path d={chartPaths.ka} fill="rgba(214, 69, 69, 0.72)" />
                </svg>
                <div className="mt-1 flex items-center justify-between font-mono-tech text-[10px] text-[#8f96a6]">
                  <span>{formatUtcTimestamp(timelinePoints[0].t)}</span>
                  <span>
                    {formatUtcTimestamp(timelinePoints[timelinePoints.length - 1].t)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex h-20 items-center justify-center text-xs text-[#8f96a6]">
                Dominance curve populates automatically as 5-minute collector snapshots accumulate.
              </div>
            )}
          </div>
        </section>

        {/* Live Event Feed & Latest Active Captures */}
        <section className="poe-panel flex flex-col rounded-xl p-4 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#f2e7d0]">
              {(history?.events.length ?? 0) > 0 ? "Recent War Events" : "Latest Live Captures"}
            </h2>
            <span className="font-mono-tech text-[11px] text-[#9aa0ae]">
              {(history?.events.length ?? 0) > 0
                ? `${history?.events.length ?? 0} diff events`
                : `Top ${recentCaptures.length} newest`}
            </span>
          </div>

          <div className="mt-3 max-h-[680px] flex-1 space-y-2 overflow-y-auto pr-1">
            {(history?.events ?? []).slice(0, 40).map((ev) => {
              const badge = eventBadge(ev);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onFocusCastle(ev.castleIndex)}
                  className="w-full rounded-lg border border-white/8 bg-white/[0.02] p-2.5 text-left transition hover:border-[#c89b3c]/50 hover:bg-white/[0.05]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.icon} {badge.label}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#8f96a6]">
                      {formatUtcTimestamp(ev.timestamp)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[#ece4d4]">
                    <strong className="font-mono-tech text-[#e6be6a]">#{ev.castleIndex}</strong>{" "}
                    <span className={FACTION_THEME[ev.faction].textClass}>{ev.faction}</span> —{" "}
                    <span className="font-mono-tech">{ev.account}</span>
                  </div>
                  {ev.previousAccount && ev.type === "capture" && (
                    <div className="mt-0.5 text-[11px] text-[#8f96a6]">
                      From {ev.previousAccount} ({ev.previousFaction})
                    </div>
                  )}
                </button>
              );
            })}

            {(history?.events.length ?? 0) < 10 && recentCaptures.length > 0 && (
              <>
                {(history?.events.length ?? 0) > 0 && (
                  <div className="pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#c89b3c]">
                    Latest Live Captures (GGG Timestamps)
                  </div>
                )}
                {recentCaptures.map((castle) => (
                  <button
                    key={`live-cap-${castle.index}`}
                    type="button"
                    onClick={() => onFocusCastle(castle.index)}
                    className="w-full rounded-lg border border-white/8 bg-white/[0.02] p-2.5 text-left transition hover:border-[#c89b3c]/50 hover:bg-white/[0.05]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#c89b3c]/40 bg-[#c89b3c]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f3d48a]">
                        <Swords className="h-3 w-3" /> Captured
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#8f96a6]">
                        {formatUtcTimestamp(castle.captured)}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-[#ece4d4]">
                      <strong className="font-mono-tech text-[#e6be6a]">#{castle.index}</strong>{" "}
                      <span className={FACTION_THEME[castle.faction].textClass}>
                        {castle.faction}
                      </span>{" "}
                      — <span className="font-mono-tech">{castle.account}</span>
                    </div>
                    <div className="mt-0.5 font-mono-tech text-[10px] text-[#8f96a6]">
                      Block ({castle.blockX}, {castle.blockY}) •{" "}
                      {Math.round(castle.relativeStrength * 100)}% str • {castle.commanders} cmd
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Leaderboards Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Longest Held Castles (Day 1 Live) */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#c89b3c]" />
            <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
              King of the Hill — Longest Held Castles
            </h3>
          </div>
          <div className="mt-3 space-y-1.5">
            {longestHeld.map(({ castle, heldMs }, idx) => (
              <button
                key={castle.index}
                type="button"
                onClick={() => onFocusCastle(castle.index)}
                className="flex w-full items-center justify-between rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-left text-xs hover:border-[#c89b3c]/50"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <span className="font-mono-tech w-5 text-[#8f96a6]">{idx + 1}.</span>
                  <span className="font-mono-tech font-bold text-[#e6be6a]">#{castle.index}</span>
                  <span className={`font-semibold ${FACTION_THEME[castle.faction].textClass}`}>
                    {castle.faction}
                  </span>
                  <span className="truncate font-mono-tech text-[#d6cebd]">{castle.account}</span>
                </div>
                <span className="shrink-0 font-mono-tech font-semibold text-[#f2e7d0]">
                  {formatDurationCompact(heldMs)}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Top Accounts by Current Holdings (Day 1 Live) */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#e09f3e]" />
            <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
              Top Accounts by Active Holdings
            </h3>
          </div>
          <div className="mt-3 space-y-1.5">
            {topHoldings.map((acc, idx) => (
              <button
                key={acc.account}
                type="button"
                onClick={() => onFocusCastle(acc.castleIndices[0])}
                className="flex w-full items-center justify-between rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-left text-xs hover:border-[#c89b3c]/50"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <span className="font-mono-tech w-5 text-[#8f96a6]">{idx + 1}.</span>
                  <span className="truncate font-mono-tech font-semibold text-[#f2e7d0]">
                    {acc.account}
                  </span>
                  <span className={`text-[11px] ${FACTION_THEME[acc.faction].textClass}`}>
                    {acc.faction}
                  </span>
                </div>
                <span className="shrink-0 font-mono-tech text-[11px] text-[#d6cebd]">
                  <strong className="text-[#e6be6a]">{acc.castles}</strong> castles •{" "}
                  {acc.totalCommanders} cmd
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Most Contested Castles */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-red-400" />
            <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
              Most Contested Castles (Meatgrinder)
            </h3>
          </div>
          <div className="mt-3 space-y-1.5">
            {mostContested.map((item, idx) => (
              <button
                key={item.index}
                type="button"
                onClick={() => onFocusCastle(item.index)}
                className="flex w-full items-center justify-between rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-left text-xs hover:border-red-400/50"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech w-5 text-[#8f96a6]">{idx + 1}.</span>
                  <span className="font-mono-tech font-bold text-[#e6be6a]">#{item.index}</span>
                  {item.castle && (
                    <span className={FACTION_THEME[item.castle.faction].textClass}>
                      {item.castle.faction}
                    </span>
                  )}
                </div>
                <span className="font-mono-tech font-bold text-red-300">
                  {item.count} captures
                </span>
              </button>
            ))}
            {mostContested.length === 0 && (
              <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-[#8f96a6]">
                Populates automatically as castle captures are recorded over time.
              </div>
            )}
          </div>
        </section>

        {/* Top Historical Conquerors */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
              Top Historical Conquerors
            </h3>
          </div>
          <div className="mt-3 space-y-1.5">
            {topHistoricalConquerors.map((item, idx) => (
              <div
                key={item.account}
                className="flex items-center justify-between rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono-tech w-5 text-[#8f96a6]">{idx + 1}.</span>
                  <span className="truncate font-mono-tech text-[#f2e7d0]">{item.account}</span>
                </div>
                <span className="font-mono-tech font-bold text-emerald-300">
                  {item.captures} captures
                </span>
              </div>
            ))}
            {topHistoricalConquerors.length === 0 && (
              <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-[#8f96a6]">
                Tracks cumulative captures per account across the league via the 5-minute collector.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
