"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Flame, Moon, Shield } from "lucide-react";
import { getLeagueOrDefault } from "@/lib/leagues";
import { buildUniqueEdges } from "@/lib/tactics";
import { FACTION_THEME, KNOWN_FACTIONS } from "@/lib/theme";
import type { Castle, OverlayConfig, WarSnapshot, WarSummary } from "@/lib/types";

interface OverlayViewProps {
  config: OverlayConfig;
  previewMode?: boolean;
}

interface CastlesPayload {
  snapshot: WarSnapshot;
  summary: WarSummary;
}

function MiniAtlasSvg({ castles, highlightAccount }: { castles: Castle[]; highlightAccount: string }) {
  const edges = useMemo(() => buildUniqueEdges(castles), [castles]);
  const positions = useMemo(() => {
    if (castles.length === 0) return new Map<number, { x: number; y: number }>();
    const xs = castles.map((c) => c.blockX);
    const ys = castles.map((c) => c.blockY);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(4, maxX - minX);
    const spanY = Math.max(4, maxY - minY);
    const map = new Map<number, { x: number; y: number }>();
    for (const c of castles) {
      map.set(c.index, {
        x: 20 + ((c.blockX - minX) / spanX) * 280,
        y: 16 + (1 - (c.blockY - minY) / spanY) * 168,
      });
    }
    return map;
  }, [castles]);

  const acct = highlightAccount.trim().toLowerCase();

  return (
    <svg viewBox="0 0 320 200" className="h-full w-full">
      {edges.map((e) => {
        const p1 = positions.get(e.from);
        const p2 = positions.get(e.to);
        if (!p1 || !p2) return null;
        return (
          <line
            key={`${e.from}-${e.to}`}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={e.contested ? "rgba(230,190,106,0.55)" : "rgba(148,163,184,0.22)"}
            strokeWidth={e.contested ? 1.2 : 0.7}
          />
        );
      })}
      {castles.map((c) => {
        const p = positions.get(c.index);
        if (!p) return null;
        const owned = acct !== "" && c.account.toLowerCase().includes(acct);
        return (
          <g key={c.index} transform={`translate(${p.x}, ${p.y})`}>
            {(c.flags.bloodMoon || c.flags.underAttack) && (
              <circle
                r={7.5}
                fill="none"
                stroke={c.flags.bloodMoon ? "#dc2626" : "#f59e0b"}
                strokeWidth={1.6}
                className="animate-blood-pulse"
              />
            )}
            {owned && (
              <circle r={6.5} fill="none" stroke="#ffffff" strokeWidth={1.6} />
            )}
            <circle
              r={owned ? 4.4 : 3.4}
              fill={FACTION_THEME[c.faction].hex}
              stroke="#080a0f"
              strokeWidth={1}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function OverlayView({ config, previewMode = false }: OverlayViewProps) {
  const [data, setData] = useState<CastlesPayload | null>(null);
  const leagueDef = getLeagueOrDefault(config.league);

  useEffect(() => {
    if (previewMode) return;
    document.documentElement.classList.add("obs-transparent");
    return () => {
      document.documentElement.classList.remove("obs-transparent");
    };
  }, [previewMode]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/castles?league=${encodeURIComponent(config.league)}`, {
          signal,
        });
        if (!res.ok || signal?.aborted) return;
        const json = (await res.json()) as CastlesPayload;
        if (!signal?.aborted) setData(json);
      } catch {
        // Retain last known HUD frame silently inside OBS
      }
    },
    [config.league]
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = setInterval(() => void load(controller.signal), 300_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [load]);

  const castles = useMemo(() => data?.snapshot.castles ?? [], [data]);
  const summary = data?.summary ?? null;

  const watchedCastles = useMemo(() => {
    const q = config.account.trim().toLowerCase();
    if (!q) return [];
    return castles.filter((c) => c.account.toLowerCase().includes(q));
  }, [castles, config.account]);

  const containerStyle: React.CSSProperties = {
    opacity: config.opacity,
    transform: `scale(${config.scale})`,
    transformOrigin: "top left",
  };

  if (config.layout === "compact-bar") {
    return (
      <div
        style={containerStyle}
        className={`w-[540px] rounded-xl border border-[#c89b3c]/55 bg-[#0b0d13]/92 px-3.5 py-2.5 shadow-2xl backdrop-blur-md ${
          previewMode ? "" : "m-2"
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold tracking-wider text-[#f3d48a]">
              CONQUERORS
            </span>
            <span className="rounded border border-[#c89b3c]/35 bg-[#c89b3c]/15 px-1.5 py-0.5 font-mono-tech text-[10px] text-[#e6be6a]">
              {leagueDef.shortLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono-tech text-xs">
            {KNOWN_FACTIONS.map((faction) => {
              const highlight = config.faction === faction;
              return (
                <span
                  key={faction}
                  className={`inline-flex items-center gap-1.5 ${
                    highlight ? "font-bold underline decoration-[#e6be6a] underline-offset-4" : ""
                  }`}
                >
                  <img
                    src={FACTION_THEME[faction].crestSrc}
                    alt={faction}
                    className="h-4 w-4 rounded-sm object-cover"
                  />
                  <span style={{ color: FACTION_THEME[faction].hex }}>
                    {summary?.counts[faction] ?? "—"}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-white/10">
          {KNOWN_FACTIONS.map((faction) => (
            <div
              key={faction}
              style={{
                width: `${summary?.percentages[faction] ?? 33.3}%`,
                backgroundColor: FACTION_THEME[faction].hex,
              }}
            />
          ))}
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono-tech text-[10px] text-[#b8b0a0]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <Moon className="h-3 w-3 text-red-400" /> BM: {summary?.bloodMoonCount ?? 0}
            </span>
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3 w-3 text-amber-400" /> Siege: {summary?.underAttackCount ?? 0}
            </span>
          </div>
          {config.account && (
            <span className="truncate text-[#f3d48a]">
              {config.account}: {watchedCastles.length} held
            </span>
          )}
        </div>
      </div>
    );
  }

  if (config.layout === "mini-map") {
    return (
      <div
        style={containerStyle}
        className={`w-[344px] rounded-xl border border-[#c89b3c]/55 bg-[#0b0d13]/92 p-3 shadow-2xl backdrop-blur-md ${
          previewMode ? "" : "m-2"
        }`}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-display font-bold tracking-wider text-[#f3d48a]">
            ATLAS WAR MAP
          </span>
          <span className="font-mono-tech text-[10px] text-[#c89b3c]">
            {leagueDef.shortLabel} • {summary?.totalCastles ?? 0} castles
          </span>
        </div>

        <div className="mt-2 h-[220px] rounded-lg border border-white/10 bg-[#07090d]/90 p-1">
          <MiniAtlasSvg castles={castles} highlightAccount={config.account} />
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono-tech text-[11px]">
          {KNOWN_FACTIONS.map((faction) => (
            <div
              key={faction}
              className={`rounded border px-1.5 py-1 ${
                config.faction === faction
                  ? "border-[#e6be6a]/70 bg-[#c89b3c]/20"
                  : "border-white/8 bg-white/[0.03]"
              }`}
            >
              <div className="text-[10px] text-[#b4bac6]">{faction}</div>
              <div className="font-bold" style={{ color: FACTION_THEME[faction].hex }}>
                {summary?.counts[faction] ?? "—"}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // full-hud layout
  return (
    <div
      style={containerStyle}
      className={`w-[404px] rounded-xl border border-[#c89b3c]/60 bg-[#0b0d13]/94 p-3 shadow-2xl backdrop-blur-md ${
        previewMode ? "" : "m-2"
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="font-display text-xs font-bold tracking-widest text-[#f3d48a]">
            CONQUERORS OF WRAECLAST
          </div>
          <div className="font-mono-tech text-[10px] text-[#9aa0ae]">
            {leagueDef.apiName}
          </div>
        </div>
        <div className="flex items-center gap-1.5 font-mono-tech text-[10px]">
          <span className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 text-red-200">
            <Moon className="h-2.5 w-2.5" /> {summary?.bloodMoonCount ?? 0}
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-amber-200">
            <Flame className="h-2.5 w-2.5" /> {summary?.underAttackCount ?? 0}
          </span>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-12 gap-2">
        <div className="col-span-7 h-[155px] rounded-lg border border-white/10 bg-[#07090d]/90 p-1">
          <MiniAtlasSvg castles={castles} highlightAccount={config.account} />
        </div>

        <div className="col-span-5 flex flex-col justify-between gap-1.5">
          {KNOWN_FACTIONS.map((faction) => (
            <div
              key={faction}
              className={`flex items-center justify-between rounded-lg border px-2 py-1.5 ${
                config.faction === faction
                  ? "border-[#e6be6a]/70 bg-[#c89b3c]/20"
                  : "border-white/8 bg-white/[0.03]"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <img
                  src={FACTION_THEME[faction].crestSrc}
                  alt={faction}
                  className="h-5 w-5 rounded-sm object-cover"
                />
                <span className="text-[11px] font-semibold text-[#ece4d4]">{faction}</span>
              </div>
              <span
                className="font-mono-tech text-xs font-bold"
                style={{ color: FACTION_THEME[faction].hex }}
              >
                {summary?.counts[faction] ?? "—"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {config.account && (
        <div className="mt-2 flex items-center justify-between rounded-lg border border-[#c89b3c]/35 bg-[#c89b3c]/10 px-2.5 py-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1.5 truncate text-[#f3d48a]">
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono-tech">{config.account}</span>
          </span>
          <span className="shrink-0 font-mono-tech font-bold text-white">
            {watchedCastles.length > 0
              ? `${watchedCastles.length} castle${watchedCastles.length > 1 ? "s" : ""} (#${watchedCastles
                  .slice(0, 3)
                  .map((c) => c.index)
                  .join(", #")})`
              : "0 held"}
          </span>
        </div>
      )}
    </div>
  );
}
