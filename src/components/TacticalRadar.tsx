"use client";

import { useMemo, useState } from "react";
import { Crosshair, Flame, Moon, Shield, ShieldAlert, Target } from "lucide-react";
import {
  computeChokepoints,
  computeSoftTargets,
  computeVulnerableDefenses,
} from "@/lib/tactics";
import { FACTION_THEME, KNOWN_FACTIONS } from "@/lib/theme";
import type { Castle, KnownFaction } from "@/lib/types";

interface TacticalRadarProps {
  castles: Castle[];
  onFocusCastle: (index: number) => void;
}

export function TacticalRadar({ castles, onFocusCastle }: TacticalRadarProps) {
  const [perspective, setPerspective] = useState<KnownFaction>("Ezomyte");

  const softTargets = useMemo(
    () => computeSoftTargets(castles, perspective).slice(0, 12),
    [castles, perspective]
  );
  const vulnerableDefenses = useMemo(
    () => computeVulnerableDefenses(castles, perspective).slice(0, 12),
    [castles, perspective]
  );
  const chokepoints = useMemo(
    () => computeChokepoints(castles).slice(0, 12),
    [castles]
  );

  return (
    <div className="space-y-4">
      {/* Perspective Bar */}
      <div className="poe-panel flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f2e7d0]">
            Tactical War Radar
          </h2>
          <p className="text-xs text-[#9aa0ae]">
            Graph-computed frontline targets, exposed friendly bastions, and Atlas articulation
            chokepoints.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#9aa0ae]">Perspective:</span>
          <div className="inline-flex rounded-lg border border-[#c89b3c]/25 bg-[#0e1017] p-1">
            {KNOWN_FACTIONS.map((faction) => {
              const active = faction === perspective;
              const theme = FACTION_THEME[faction];
              return (
                <button
                  key={faction}
                  type="button"
                  onClick={() => setPerspective(faction)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#1e2330] text-[#f5e6c8] ring-1 ring-[#c89b3c]/60"
                      : "text-[#9aa0ae] hover:text-white"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: theme.hex }}
                  />
                  {faction}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Three Tactical Boards */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Soft Targets */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
                Priority Soft Targets
              </h3>
            </div>
            <span className="font-mono-tech text-[11px] text-[#9aa0ae]">
              Adjacent to {perspective}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#8f96a6]">
            Enemy frontline castles with the lowest combined strength and garrisoned commanders.
          </p>

          <div className="mt-3 space-y-2">
            {softTargets.map((item) => {
              const c = item.castle;
              const theme = FACTION_THEME[c.faction];
              return (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => onFocusCastle(c.index)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-[#c89b3c]/60 hover:bg-white/[0.05]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#e6be6a]">
                        #{c.index}
                      </span>
                      <span className={`text-xs font-semibold ${theme.textClass}`}>
                        {c.faction}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#8f96a6]">
                        ({c.blockX}, {c.blockY})
                      </span>
                      {c.flags.bloodMoon && <Moon className="h-3 w-3 text-red-400" />}
                      {c.flags.underAttack && <Flame className="h-3 w-3 text-amber-400" />}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#b4bac6]">{c.account}</div>
                  </div>

                  <div className="shrink-0 text-right font-mono-tech">
                    <div className="text-xs font-bold text-emerald-400">
                      Score {item.vulnerabilityScore.toFixed(0)}
                    </div>
                    <div className="text-[10px] text-[#9aa0ae]">
                      {Math.round(c.relativeStrength * 100)}% str • {c.commanders} cmd
                    </div>
                  </div>
                </button>
              );
            })}
            {softTargets.length === 0 && (
              <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-[#8f96a6]">
                No hostile castles currently border {perspective}.
              </div>
            )}
          </div>
        </section>

        {/* Vulnerable Defenses */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
                Vulnerable Defenses
              </h3>
            </div>
            <span className="font-mono-tech text-[11px] text-[#9aa0ae]">
              {perspective} Frontline
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#8f96a6]">
            Friendly castles bordering hostile forces that need commanders or reinforcement.
          </p>

          <div className="mt-3 space-y-2">
            {vulnerableDefenses.map((item) => {
              const c = item.castle;
              return (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => onFocusCastle(c.index)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-amber-400/60 hover:bg-white/[0.05]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#e6be6a]">
                        #{c.index}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#8f96a6]">
                        ({c.blockX}, {c.blockY})
                      </span>
                      <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-300">
                        {item.adjacentEnemyCount} hostile adj
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#b4bac6]">{c.account}</div>
                  </div>

                  <div className="shrink-0 text-right font-mono-tech">
                    <div className="text-xs font-bold text-amber-400">
                      Risk {item.vulnerabilityScore.toFixed(0)}
                    </div>
                    <div className="text-[10px] text-[#9aa0ae]">
                      {Math.round(c.relativeStrength * 100)}% str • {c.commanders} cmd
                    </div>
                  </div>
                </button>
              );
            })}
            {vulnerableDefenses.length === 0 && (
              <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-[#8f96a6]">
                No exposed {perspective} frontline castles found.
              </div>
            )}
          </div>
        </section>

        {/* Strategic Chokepoints */}
        <section className="poe-panel rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-purple-400" />
              <h3 className="font-display text-sm font-semibold text-[#f2e7d0]">
                Strategic Chokepoints
              </h3>
            </div>
            <span className="font-mono-tech text-[11px] text-[#9aa0ae]">Atlas Graph</span>
          </div>
          <p className="mt-1 text-[11px] text-[#8f96a6]">
            Articulation bridges and highest-betweenness hubs whose capture splits supply lines.
          </p>

          <div className="mt-3 space-y-2">
            {chokepoints.map((cp) => {
              const c = cp.castle;
              const theme = FACTION_THEME[c.faction];
              return (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => onFocusCastle(c.index)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-purple-400/60 hover:bg-white/[0.05]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#e6be6a]">
                        #{c.index}
                      </span>
                      <span className={`text-xs font-semibold ${theme.textClass}`}>
                        {c.faction}
                      </span>
                      {cp.isArticulation && (
                        <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                          Bridge
                        </span>
                      )}
                      {!cp.isArticulation && cp.factionCut && (
                        <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-200">
                          Faction Cut
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#b4bac6]">
                      {c.account} • {cp.degree} links
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono-tech">
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-purple-300">
                      <Crosshair className="h-3 w-3" />
                      {(cp.betweenness * 100).toFixed(1)}
                    </div>
                    <div className="text-[10px] text-[#9aa0ae]">centrality</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
