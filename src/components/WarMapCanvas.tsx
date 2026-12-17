"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { buildUniqueEdges, computeChokepoints, getFrontlineIndices } from "@/lib/tactics";
import { FACTION_THEME } from "@/lib/theme";
import type { Castle, Faction } from "@/lib/types";

export type MapLayerMode = "factions" | "strength" | "commanders" | "heatmap";

interface WarMapCanvasProps {
  castles: Castle[];
  selectedCastleIndex: number | null;
  onSelectCastle: (index: number) => void;
  layerMode: MapLayerMode;
  factionFilter: Faction | "ALL";
  frontlineOnly: boolean;
  flagsOnly: boolean;
  searchQuery: string;
  heatmap?: Record<string, number>;
  heightClass?: string;
}

function interpolateHeatColor(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped < 0.33) return "#3b82f6";
  if (clamped < 0.66) return "#f59e0b";
  return "#ef4444";
}

function interpolateStrengthColor(strength: number): string {
  if (strength < 0.25) return "#ef4444";
  if (strength < 0.55) return "#f59e0b";
  if (strength < 0.85) return "#22c55e";
  return "#38bdf8";
}

export function WarMapCanvas({
  castles,
  selectedCastleIndex,
  onSelectCastle,
  layerMode,
  factionFilter,
  frontlineOnly,
  flagsOnly,
  searchQuery,
  heatmap = {},
  heightClass = "h-[580px]",
}: WarMapCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const byIndex = useMemo(() => new Map(castles.map((c) => [c.index, c])), [castles]);
  const edges = useMemo(() => buildUniqueEdges(castles), [castles]);
  const frontline = useMemo(() => getFrontlineIndices(castles), [castles]);
  const chokepointSet = useMemo(() => {
    const cps = computeChokepoints(castles);
    return new Set(cps.filter((c) => c.isArticulation).map((c) => c.castle.index));
  }, [castles]);

  const maxCommanders = useMemo(
    () => Math.max(1, ...castles.map((c) => c.commanders)),
    [castles]
  );
  const maxHeat = useMemo(
    () => Math.max(1, ...Object.values(heatmap)),
    [heatmap]
  );

  // Project (blockX, blockY) onto a clean 1000x760 SVG coordinate plane (invert Y so +Y is north/up)
  const layout = useMemo(() => {
    if (castles.length === 0) {
      return { positions: new Map<number, { x: number; y: number }>() };
    }
    const xs = castles.map((c) => c.blockX);
    const ys = castles.map((c) => c.blockY);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const spanX = Math.max(4, maxX - minX);
    const spanY = Math.max(4, maxY - minY);
    const padX = 76;
    const padY = 68;
    const width = 1000 - padX * 2;
    const height = 760 - padY * 2;

    const positions = new Map<number, { x: number; y: number }>();
    for (const c of castles) {
      const nx = (c.blockX - minX) / spanX;
      const ny = (c.blockY - minY) / spanY;
      positions.set(c.index, {
        x: padX + nx * width,
        y: padY + (1 - ny) * height,
      });
    }
    return { positions };
  }, [castles]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const matchesFilter = (c: Castle): boolean => {
    if (factionFilter !== "ALL" && c.faction !== factionFilter) return false;
    if (frontlineOnly && !frontline.has(c.index)) return false;
    if (flagsOnly && !c.flags.bloodMoon && !c.flags.underAttack) return false;
    if (trimmedQuery) {
      const coord = `${c.blockX},${c.blockY}`;
      const hay = `#${c.index} ${c.index} ${c.account} ${c.faction} ${coord} (${c.blockX}, ${c.blockY})`.toLowerCase();
      if (!hay.includes(trimmedQuery)) return false;
    }
    return true;
  };

  const getNodeColor = (c: Castle): string => {
    if (layerMode === "strength") return interpolateStrengthColor(c.relativeStrength);
    if (layerMode === "commanders") return interpolateHeatColor(c.commanders / maxCommanders);
    if (layerMode === "heatmap") {
      const hits = heatmap[String(c.index)] ?? 0;
      return hits === 0 ? "#475569" : interpolateHeatColor(hits / maxHeat);
    }
    return FACTION_THEME[c.faction].hex;
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      setZoom((z) => Math.max(0.65, Math.min(4.2, Math.round(z * factor * 100) / 100)));
    };
    svg.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onNativeWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).dataset.node === "true") return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const dx = (e.clientX - dragStart.current.x) / zoom;
    const dy = (e.clientY - dragStart.current.y) / zoom;
    setPan({ x: dragStart.current.panX + dx, y: dragStart.current.panY + dy });
  };

  const handlePointerUp = () => setDragging(false);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const hoveredCastle = hoveredIndex !== null ? byIndex.get(hoveredIndex) ?? null : null;

  return (
    <div
      className={`poe-panel relative w-full overflow-hidden rounded-xl ${heightClass} select-none`}
    >
      {/* Subtle Atlas war table backdrop */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
        style={{ backgroundImage: "url('/images/atlas-bg.jpg')" }}
      />

      {/* Zoom Controls */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4.2, Math.round(z * 1.25 * 100) / 100))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.65, Math.round(z * 0.8 * 100) / 100))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Reset view"
          title="Reset pan & zoom"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-[#c89b3c]/25 bg-[#0c0e14]/90 px-3 py-1.5 text-[11px] text-[#c7bfae] backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#4ea8de]" /> Ezomyte
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e09f3e]" /> Maraketh
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d64545]" /> Karui
        </span>
        <span className="inline-flex items-center gap-1.5 border-l border-white/10 pl-3">
          <span className="h-0.5 w-4 bg-[#e6be6a]" /> Frontline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-red-500" /> Blood Moon / Siege
        </span>
      </div>

      {/* Hover Tooltip */}
      {hoveredCastle && (
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-[#c89b3c]/40 bg-[#0b0d13]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <span className="font-mono-tech font-bold text-[#e6be6a]">#{hoveredCastle.index}</span>
            <span className={`font-semibold ${FACTION_THEME[hoveredCastle.faction].textClass}`}>
              {hoveredCastle.faction}
            </span>
            <span className="font-mono-tech text-[11px] text-[#8f96a6]">
              ({hoveredCastle.blockX}, {hoveredCastle.blockY})
            </span>
          </div>
          <div className="mt-0.5 text-[#ece4d4]">{hoveredCastle.account}</div>
          <div className="mt-1 flex items-center gap-3 font-mono-tech text-[11px] text-[#9aa0ae]">
            <span>Str {Math.round(hoveredCastle.relativeStrength * 100)}%</span>
            <span>Cmd {hoveredCastle.commanders}</span>
            {chokepointSet.has(hoveredCastle.index) && (
              <span className="text-[#e6be6a]">Chokepoint</span>
            )}
          </div>
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox="0 0 1000 760"
        className={`relative h-full w-full touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <defs>
          <filter id="castleGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g
          transform={`translate(500 380) scale(${zoom}) translate(${-500 + pan.x} ${-380 + pan.y})`}
        >
          {/* Adjacency Edges */}
          {edges.map((edge) => {
            const p1 = layout.positions.get(edge.from);
            const p2 = layout.positions.get(edge.to);
            if (!p1 || !p2) return null;

            const isConnectedToSelected =
              selectedCastleIndex !== null &&
              (edge.from === selectedCastleIndex || edge.to === selectedCastleIndex);

            return (
              <line
                key={`${edge.from}-${edge.to}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  isConnectedToSelected
                    ? "#f5d78e"
                    : edge.contested
                      ? "rgba(230, 190, 106, 0.52)"
                      : "rgba(148, 163, 184, 0.2)"
                }
                strokeWidth={isConnectedToSelected ? 2.6 : edge.contested ? 1.8 : 1.1}
                strokeDasharray={edge.contested && !isConnectedToSelected ? "5 4" : undefined}
              />
            );
          })}

          {/* Castle Nodes */}
          {castles.map((castle) => {
            const pos = layout.positions.get(castle.index);
            if (!pos) return null;

            const matched = matchesFilter(castle);
            const isSelected = castle.index === selectedCastleIndex;
            const isNeighborOfSelected =
              selectedCastleIndex !== null &&
              byIndex.get(selectedCastleIndex)?.adjacentIndices.includes(castle.index);
            const isChokepoint = chokepointSet.has(castle.index);
            const fill = getNodeColor(castle);
            const radius =
              (isSelected ? 12 : 7 + Math.min(5, Math.sqrt(castle.commanders) * 0.42)) *
              (isChokepoint ? 1.12 : 1);

            return (
              <g
                key={castle.index}
                transform={`translate(${pos.x}, ${pos.y})`}
                opacity={matched || isSelected ? 1 : 0.16}
                className="cursor-pointer transition-opacity duration-200"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectCastle(castle.index);
                }}
                onMouseEnter={() => setHoveredIndex(castle.index)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {/* Blood Moon or Under Attack Pulsing Ring */}
                {(castle.flags.bloodMoon || castle.flags.underAttack) && (
                  <circle
                    r={radius + 7}
                    fill="none"
                    stroke={castle.flags.bloodMoon ? "#dc2626" : "#f59e0b"}
                    strokeWidth={2.2}
                    className="animate-blood-pulse"
                  />
                )}

                {/* Selected or Neighbor Highlight Ring */}
                {(isSelected || isNeighborOfSelected) && (
                  <circle
                    r={radius + 4.5}
                    fill="none"
                    stroke={isSelected ? "#f8e0a1" : "rgba(248, 224, 161, 0.5)"}
                    strokeWidth={isSelected ? 2.4 : 1.3}
                  />
                )}

                {/* Chokepoint Outer Diamond */}
                {isChokepoint && (
                  <rect
                    x={-radius - 2}
                    y={-radius - 2}
                    width={(radius + 2) * 2}
                    height={(radius + 2) * 2}
                    transform="rotate(45)"
                    fill="none"
                    stroke="rgba(230, 190, 106, 0.55)"
                    strokeWidth={1.1}
                  />
                )}

                {/* Core Castle Node */}
                <circle
                  data-node="true"
                  r={radius}
                  fill={fill}
                  stroke="#0b0d12"
                  strokeWidth={2}
                  filter={isSelected || castle.flags.bloodMoon ? "url(#castleGlow)" : undefined}
                />

                {/* Castle Index Label when zoomed or selected */}
                {(isSelected || zoom >= 1.45 || castles.length <= 30) && (
                  <text
                    y={radius + 12}
                    textAnchor="middle"
                    className="pointer-events-none fill-[#e4dccb] font-mono-tech text-[9px] font-semibold"
                    style={{ textShadow: "0 1px 3px rgba(0,0,0,0.95)" }}
                  >
                    #{castle.index}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
