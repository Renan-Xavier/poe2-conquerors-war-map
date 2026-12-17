"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, Compass, Flame, History, Layers, Map as MapIcon, Radar, Search } from "lucide-react";
import { getLeagueOrDefault } from "@/lib/leagues";
import { computeChokepoints, getFrontlineIndices } from "@/lib/tactics";
import { KNOWN_FACTIONS } from "@/lib/theme";
import type { Faction, HistoryBundle, LeagueSlug, WarSnapshot, WarSummary } from "@/lib/types";
import { CastleInspector } from "./CastleInspector";
import { TacticalRadar } from "./TacticalRadar";
import { TimelineRankings } from "./TimelineRankings";
import { WarHeader } from "./WarHeader";
import { type MapLayerMode, WarMapCanvas } from "./WarMapCanvas";

type ActiveTab = "map" | "radar" | "timeline";
type MapRenderMode = "2d" | "3d";

const WarMap3DCanvas = dynamic(
  () => import("./WarMap3DCanvas").then((mod) => mod.WarMap3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="poe-panel flex h-[580px] w-full items-center justify-center rounded-xl font-display text-sm tracking-widest text-[#c89b3c]">
        FORGING 3D ATLAS TERRAIN...
      </div>
    ),
  }
);

interface CastlesApiResponse {
  snapshot: WarSnapshot;
  summary: WarSummary;
  stale: boolean;
  nextRefreshSec?: number;
  error?: string;
}

const DEFAULT_REFRESH_SEC = 120;
const ERROR_RETRY_SEC = 30;

export function WarDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialLeague = getLeagueOrDefault(searchParams.get("league")).slug;
  const initialCastle = searchParams.get("castle") ? Number(searchParams.get("castle")) : null;

  const [league, setLeague] = useState<LeagueSlug>(initialLeague);
  const [activeTab, setActiveTab] = useState<ActiveTab>("map");
  const [snapshot, setSnapshot] = useState<WarSnapshot | null>(null);
  const [summary, setSummary] = useState<WarSummary | null>(null);
  const [history, setHistory] = useState<HistoryBundle | null>(null);
  const [stale, setStale] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [secondsToRefresh, setSecondsToRefresh] = useState(DEFAULT_REFRESH_SEC);
  const activeFetchRef = useRef<AbortController | null>(null);

  const [selectedCastleIndex, setSelectedCastleIndex] = useState<number | null>(
    Number.isFinite(initialCastle) ? initialCastle : null
  );
  const [layerMode, setLayerMode] = useState<MapLayerMode>("factions");
  const [mapMode, setMapMode] = useState<MapRenderMode>("2d");
  const [factionFilter, setFactionFilter] = useState<Faction | "ALL">("ALL");
  const [frontlineOnly, setFrontlineOnly] = useState(false);
  const [flagsOnly, setFlagsOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = useCallback(
    async (targetLeague: LeagueSlug, options?: { manual?: boolean; signal?: AbortSignal }) => {
      const manual = Boolean(options?.manual);
      let controller: AbortController | null = null;
      let signal = options?.signal;
      if (!signal) {
        activeFetchRef.current?.abort();
        controller = new AbortController();
        activeFetchRef.current = controller;
        signal = controller.signal;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const refreshSuffix = manual ? "&refresh=1" : "";
        const [castlesRes, historyRes] = await Promise.all([
          fetch(`/api/castles?league=${encodeURIComponent(targetLeague)}${refreshSuffix}`, {
            signal,
            cache: "no-store",
          }),
          fetch(`/api/history?league=${encodeURIComponent(targetLeague)}`, {
            signal,
            cache: manual ? "no-store" : "default",
          }),
        ]);

        if (signal.aborted) return;

        if (!castlesRes.ok) {
          throw new Error(`Castles API failed with HTTP ${castlesRes.status}`);
        }

        const ageSec = Number(castlesRes.headers.get("age") ?? 0) || 0;
        const castlesData = (await castlesRes.json()) as CastlesApiResponse;
        if (signal.aborted) return;

        setSnapshot(castlesData.snapshot);
        setSummary(castlesData.summary);
        setStale(Boolean(castlesData.stale));
        if (castlesData.error) setErrorMsg(castlesData.error);

        if (historyRes.ok) {
          const histData = (await historyRes.json()) as HistoryBundle;
          if (!signal.aborted) setHistory(histData);
        } else {
          setHistory(null);
        }

        const serverNext =
          typeof castlesData.nextRefreshSec === "number" && Number.isFinite(castlesData.nextRefreshSec)
            ? castlesData.nextRefreshSec
            : DEFAULT_REFRESH_SEC;
        setSecondsToRefresh(Math.max(20, Math.min(300, Math.round(serverNext - ageSec))));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (signal.aborted) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load Atlas war telemetry.");
        setSecondsToRefresh(ERROR_RETRY_SEC);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    activeFetchRef.current?.abort();
    activeFetchRef.current = controller;
    void loadData(league, { signal: controller.signal });
    return () => controller.abort();
  }, [league, loadData]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsToRefresh((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (secondsToRefresh !== 0) return;
    const controller = new AbortController();
    activeFetchRef.current?.abort();
    activeFetchRef.current = controller;
    void loadData(league, { signal: controller.signal });
    return () => controller.abort();
  }, [secondsToRefresh, league, loadData]);

  const castles = useMemo(() => snapshot?.castles ?? [], [snapshot]);
  const frontline = useMemo(() => getFrontlineIndices(castles), [castles]);
  const chokepointSet = useMemo(() => {
    return new Set(
      computeChokepoints(castles)
        .filter((cp) => cp.isArticulation)
        .map((cp) => cp.castle.index)
    );
  }, [castles]);

  const selectedCastle = useMemo(
    () => castles.find((c) => c.index === selectedCastleIndex) ?? null,
    [castles, selectedCastleIndex]
  );

  const handleLeagueChange = (nextLeague: LeagueSlug) => {
    setLeague(nextLeague);
    setSelectedCastleIndex(null);
    router.replace(`/?league=${nextLeague}`, { scroll: false });
  };

  const handleSelectCastle = (index: number) => {
    setSelectedCastleIndex(index);
    router.replace(`/?league=${league}&castle=${index}`, { scroll: false });
  };

  const handleFocusFromSubtab = (index: number) => {
    setActiveTab("map");
    handleSelectCastle(index);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0b0e]">
      <WarHeader
        league={league}
        onLeagueChange={handleLeagueChange}
        summary={summary}
        lastUpdate={snapshot?.lastUpdate ?? null}
        stale={stale}
        secondsToRefresh={secondsToRefresh}
        loading={loading}
        onManualRefresh={() => void loadData(league, { manual: true })}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        {errorMsg && (
          <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {/* Primary Tab Navigation */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <nav
            className="inline-flex rounded-xl border border-[#c89b3c]/25 bg-[#11141c] p-1"
            aria-label="War room sections"
          >
            <button
              type="button"
              onClick={() => setActiveTab("map")}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === "map"
                  ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                  : "text-[#c4bba8] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Compass className="h-4 w-4" />
              Live War Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("radar")}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === "radar"
                  ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                  : "text-[#c4bba8] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Radar className="h-4 w-4" />
              Tactical Radar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("timeline")}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === "timeline"
                  ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                  : "text-[#c4bba8] hover:bg-white/5 hover:text-white"
              }`}
            >
              <History className="h-4 w-4" />
              Timeline & Rankings
            </button>
          </nav>

          {activeTab === "map" && (
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border border-[#c89b3c]/45 bg-[#11141c] p-1 text-xs"
                role="group"
                aria-label="Map view mode"
              >
                <button
                  type="button"
                  onClick={() => setMapMode("2d")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                    mapMode === "2d"
                      ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                      : "text-[#c4bba8] hover:text-white"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  2D Map
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode("3d")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                    mapMode === "3d"
                      ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                      : "text-[#c4bba8] hover:text-white"
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  3D Atlas
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8f96a6]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search account, #index, or x,y..."
                  className="w-56 rounded-lg border border-[#c89b3c]/25 bg-[#11141c] py-2 pl-8 pr-3 text-xs text-[#f2e7d0] placeholder-[#7f8798] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#11141c] p-1 text-[11px]">
                <Layers className="ml-1.5 h-3.5 w-3.5 text-[#c89b3c]" />
                {(
                  [
                    ["factions", "Factions"],
                    ["strength", "Strength"],
                    ["commanders", "Commanders"],
                    ["heatmap", "Heatmap"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLayerMode(mode)}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      layerMode === mode
                        ? "bg-[#232836] text-[#f3d48a]"
                        : "text-[#9aa0ae] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Map Filter Strip */}
        {activeTab === "map" && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setFactionFilter("ALL")}
              className={`rounded-full border px-3 py-1 font-medium transition ${
                factionFilter === "ALL"
                  ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                  : "border-white/10 bg-[#11141c] text-[#9aa0ae] hover:text-white"
              }`}
            >
              All Factions
            </button>
            {KNOWN_FACTIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFactionFilter((prev) => (prev === f ? "ALL" : f))}
                className={`rounded-full border px-3 py-1 font-medium transition ${
                  factionFilter === f
                    ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                    : "border-white/10 bg-[#11141c] text-[#9aa0ae] hover:text-white"
                }`}
              >
                {f}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFrontlineOnly((v) => !v)}
              className={`rounded-full border px-3 py-1 font-medium transition ${
                frontlineOnly
                  ? "border-[#e6be6a] bg-[#c89b3c]/25 text-[#f3d48a]"
                  : "border-white/10 bg-[#11141c] text-[#9aa0ae] hover:text-white"
              }`}
            >
              Frontline Only
            </button>

            <button
              type="button"
              onClick={() => setFlagsOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-medium transition ${
                flagsOnly
                  ? "border-red-500/70 bg-red-500/20 text-red-200"
                  : "border-white/10 bg-[#11141c] text-[#9aa0ae] hover:text-white"
              }`}
            >
              <Flame className="h-3 w-3" /> Active Flags Only
            </button>
          </div>
        )}

        {/* Active Tab Content */}
        {activeTab === "map" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8 xl:col-span-9">
              {mapMode === "3d" ? (
                <WarMap3DCanvas
                  castles={castles}
                  selectedCastleIndex={selectedCastleIndex}
                  onSelectCastle={handleSelectCastle}
                  layerMode={layerMode}
                  factionFilter={factionFilter}
                  frontlineOnly={frontlineOnly}
                  flagsOnly={flagsOnly}
                  searchQuery={searchQuery}
                  heatmap={history?.stats?.heatmap}
                />
              ) : (
                <WarMapCanvas
                  castles={castles}
                  selectedCastleIndex={selectedCastleIndex}
                  onSelectCastle={handleSelectCastle}
                  layerMode={layerMode}
                  factionFilter={factionFilter}
                  frontlineOnly={frontlineOnly}
                  flagsOnly={flagsOnly}
                  searchQuery={searchQuery}
                  heatmap={history?.stats?.heatmap}
                />
              )}
            </div>
            <div className="lg:col-span-4 xl:col-span-3">
              <CastleInspector
                castle={selectedCastle}
                allCastles={castles}
                isFrontline={selectedCastle ? frontline.has(selectedCastle.index) : false}
                isChokepoint={selectedCastle ? chokepointSet.has(selectedCastle.index) : false}
                captureCount={
                  selectedCastle ? (history?.stats?.heatmap?.[String(selectedCastle.index)] ?? 0) : 0
                }
                onSelectCastle={handleSelectCastle}
              />
            </div>
          </div>
        )}

        {activeTab === "radar" && (
          <TacticalRadar castles={castles} onFocusCastle={handleFocusFromSubtab} />
        )}

        {activeTab === "timeline" && (
          <TimelineRankings
            castles={castles}
            history={history}
            onFocusCastle={handleFocusFromSubtab}
          />
        )}
      </main>

      <footer className="mt-8 border-t border-white/8 bg-[#08090c] py-4 text-center text-[11px] text-[#7f8798]">
        Fan-made community tool using the official Path of Exile 2 Endgame Castles API. Not
        affiliated with or endorsed by Grinding Gear Games.
      </footer>
    </div>
  );
}
