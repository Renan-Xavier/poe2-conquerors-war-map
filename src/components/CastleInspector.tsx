"use client";

import { Clock, Compass, Flame, Moon, Shield, Swords, Users } from "lucide-react";
import { FACTION_THEME, formatDurationCompact, formatUtcTimestamp } from "@/lib/theme";
import type { Castle } from "@/lib/types";

interface CastleInspectorProps {
  castle: Castle | null;
  allCastles: Castle[];
  isFrontline: boolean;
  isChokepoint: boolean;
  captureCount: number;
  onSelectCastle: (index: number) => void;
}

export function CastleInspector({
  castle,
  allCastles,
  isFrontline,
  isChokepoint,
  captureCount,
  onSelectCastle,
}: CastleInspectorProps) {
  if (!castle) {
    return (
      <aside className="poe-panel flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl p-6 text-center">
        <Compass className="h-10 w-10 text-[#c89b3c]/60" />
        <h3 className="font-display mt-3 text-base font-semibold text-[#f2e7d0]">
          Select a Castle on the Atlas
        </h3>
        <p className="mt-1.5 max-w-xs text-xs text-[#9aa0ae]">
          Click any fortress node to inspect its owner, relative strength, garrisoned commanders,
          active flags, and adjacent supply routes.
        </p>
      </aside>
    );
  }

  const theme = FACTION_THEME[castle.faction];
  const byIndex = new Map(allCastles.map((c) => [c.index, c]));
  const neighbors = castle.adjacentIndices
    .map((idx) => byIndex.get(idx))
    .filter((c): c is Castle => Boolean(c));

  const heldMs = Math.max(0, Date.now() - Date.parse(castle.captured));
  const strengthPct = Math.round(castle.relativeStrength * 100);

  return (
    <aside className="poe-panel flex flex-col overflow-hidden rounded-xl border-[#c89b3c]/40">
      {/* Ornate PoE2 Valako-inspired Header Plaque */}
      <div className="border-b border-[#c89b3c]/35 bg-gradient-to-b from-[#231914] via-[#171211] to-[#11131a] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <img
            src={theme.crestSrc}
            alt={`${castle.faction} crest`}
            className="h-12 w-12 rounded-lg border border-[#c89b3c]/55 object-cover shadow-lg"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold tracking-wider text-[#f3dfb8]">
                CASTLE #{castle.index}
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${theme.badgeClass}`}
              >
                {castle.faction}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[#b7aa94]">
              {theme.stronghold} • Block{" "}
              <span className="font-mono-tech text-[#ece4d4]">
                ({castle.blockX}, {castle.blockY})
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col p-4">

      {/* Tactical Status Badges */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {castle.flags.bloodMoon && (
          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/60 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-red-200">
            <Moon className="h-3 w-3" /> Blood Moon
          </span>
        )}
        {castle.flags.underAttack && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
            <Flame className="h-3 w-3" /> Under Attack
          </span>
        )}
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            isFrontline
              ? "border-[#e6be6a]/50 bg-[#c89b3c]/15 text-[#f0cf85]"
              : "border-white/10 bg-white/5 text-[#9aa0ae]"
          }`}
        >
          <Swords className="h-3 w-3" />
          {isFrontline ? "Frontline" : "Interior"}
        </span>
        {isChokepoint && (
          <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200">
            <Shield className="h-3 w-3" /> Chokepoint
          </span>
        )}
      </div>

      <div className="poe-gold-divider my-3.5" />

      {/* Telemetry Grid */}
      <div className="space-y-3 text-xs">
        <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#8f96a6]">Current Owner</div>
          <div className="font-mono-tech mt-0.5 truncate text-sm font-semibold text-[#f2e7d0]">
            {castle.account}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#9aa0ae]">
            <Clock className="h-3 w-3 text-[#c89b3c]" />
            Held {formatDurationCompact(heldMs)} ({formatUtcTimestamp(castle.captured)})
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8f96a6]">
              <span>Strength</span>
              <span className="font-mono-tech font-bold text-[#ece4d4]">{strengthPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${strengthPct}%`,
                  backgroundColor:
                    strengthPct < 30 ? "#ef4444" : strengthPct < 65 ? "#f59e0b" : "#22c55e",
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#8f96a6]">
              <Users className="h-3 w-3 text-[#c89b3c]" /> Commanders
            </div>
            <div className="font-mono-tech mt-1 text-lg font-bold text-[#f2e7d0]">
              {castle.commanders}
            </div>
          </div>
        </div>

        {captureCount > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px]">
            <span className="text-[#9aa0ae]">Recorded Captures (History)</span>
            <span className="font-mono-tech font-bold text-[#e6be6a]">{captureCount}</span>
          </div>
        )}
      </div>

      {/* Adjacent Castles */}
      <div className="mt-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c89b3c]">
          Adjacent Castles ({neighbors.length})
        </div>
        <div className="mt-2 flex flex-col gap-1.5">
          {neighbors.map((n) => {
            const nTheme = FACTION_THEME[n.faction];
            const hostile = n.faction !== castle.faction;
            return (
              <button
                key={n.index}
                type="button"
                onClick={() => onSelectCastle(n.index)}
                className="flex items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-2.5 py-2 text-left text-xs transition hover:border-[#c89b3c]/50 hover:bg-white/[0.05]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: nTheme.hex }}
                  />
                  <span className="font-mono-tech font-semibold text-[#ece4d4]">#{n.index}</span>
                  <span className={`text-[11px] ${nTheme.textClass}`}>{n.faction}</span>
                  {hostile && (
                    <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-300">
                      Hostile
                    </span>
                  )}
                </div>
                <span className="font-mono-tech text-[11px] text-[#9aa0ae]">
                  {Math.round(n.relativeStrength * 100)}% • {n.commanders} cmd
                </span>
              </button>
            );
          })}
          {neighbors.length === 0 && (
            <div className="text-xs text-[#8f96a6]">No adjacent castles in this league.</div>
          )}
        </div>
      </div>
      </div>
    </aside>
  );
}
