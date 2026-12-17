"use client";

import Link from "next/link";
import { Flame, Moon, Radio, RefreshCw, ShieldAlert, Tv } from "lucide-react";
import { LEAGUES } from "@/lib/leagues";
import { FACTION_THEME, formatUtcTimestamp, KNOWN_FACTIONS } from "@/lib/theme";
import type { LeagueSlug, WarSummary } from "@/lib/types";

interface WarHeaderProps {
  league: LeagueSlug;
  onLeagueChange: (slug: LeagueSlug) => void;
  summary: WarSummary | null;
  lastUpdate: string | null;
  stale: boolean;
  secondsToRefresh: number;
  loading: boolean;
  onManualRefresh: () => void;
}

export function WarHeader({
  league,
  onLeagueChange,
  summary,
  lastUpdate,
  stale,
  secondsToRefresh,
  loading,
  onManualRefresh,
}: WarHeaderProps) {
  const mins = Math.floor(secondsToRefresh / 60);
  const secs = String(secondsToRefresh % 60).padStart(2, "0");

  return (
    <header className="relative overflow-hidden border-b border-[#c89b3c]/25 bg-[#0b0d12]">
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
        style={{ backgroundImage: "url('/images/hero-banner.jpg')" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0b0e]/70 via-[#0a0b0e]/82 to-[#0a0b0e]" />

      <div className="relative mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded border border-[#c89b3c]/40 bg-[#c89b3c]/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e6be6a]">
                <Radio className="h-3 w-3 text-emerald-400" />
                Live Atlas Telemetry
              </span>
              {stale && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  <ShieldAlert className="h-3 w-3" />
                  Fallback Snapshot
                </span>
              )}
            </div>
            <h1 className="font-display mt-1.5 text-2xl font-bold tracking-wide text-[#f2e7d0] sm:text-3xl">
              Conquerors of Wraeclast{" "}
              <span className="whitespace-nowrap text-base font-medium tracking-widest text-[#c89b3c] sm:text-lg">
                WAR MAP
              </span>
            </h1>
            <p className="mt-0.5 text-xs text-[#9aa0ae]">
              Path of Exile 2 Endgame Castle Tracker • Last GGG Update:{" "}
              <span className="font-mono-tech text-[#d8cfbe]">
                {lastUpdate ? formatUtcTimestamp(lastUpdate) : "Loading..."}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-[#c89b3c]/25 bg-[#10131a]/90 p-1"
              role="group"
              aria-label="League selector"
            >
              {LEAGUES.map((item) => {
                const active = item.slug === league;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => onLeagueChange(item.slug)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#c89b3c] text-[#0a0b0e] shadow"
                        : "text-[#c4bba8] hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onManualRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c89b3c]/30 bg-[#141720]/90 px-3 py-2 text-xs font-medium text-[#e4d9c3] transition hover:border-[#c89b3c]/70 hover:bg-[#1c202c] disabled:opacity-50"
              title="Refresh live state"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#c89b3c] ${loading ? "animate-spin" : ""}`} />
              <span className="font-mono-tech">{mins}:{secs}</span>
            </button>

            <Link
              href={`/overlay/setup?league=${league}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c89b3c]/60 bg-gradient-to-b from-[#c89b3c]/25 to-[#c89b3c]/10 px-3.5 py-2 text-xs font-semibold text-[#f3d48a] transition hover:border-[#e6be6a] hover:bg-[#c89b3c]/30"
            >
              <Tv className="h-3.5 w-3.5" />
              OBS Overlay
            </Link>
          </div>
        </div>

        {/* Faction Domination Bar */}
        <div className="mt-4 rounded-xl border border-[#c89b3c]/20 bg-[#101218]/85 p-3 backdrop-blur-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {KNOWN_FACTIONS.map((faction) => {
              const theme = FACTION_THEME[faction];
              const count = summary?.counts[faction] ?? 0;
              const pct = summary?.percentages[faction] ?? 0;
              return (
                <div
                  key={faction}
                  className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={theme.crestSrc}
                      alt={`${faction} crest`}
                      className="h-9 w-9 rounded-md border border-[#c89b3c]/30 object-cover"
                    />
                    <div>
                      <div className="font-display text-sm font-semibold tracking-wide text-[#f2e7d0]">
                        {faction}
                      </div>
                      <div className="text-[11px] text-[#8f96a6]">{theme.stronghold}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tech text-lg font-bold" style={{ color: theme.hex }}>
                      {count}
                    </div>
                    <div className="font-mono-tech text-[11px] text-[#9aa0ae]">{pct.toFixed(1)}%</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[#1a1d26] ring-1 ring-white/10">
            {KNOWN_FACTIONS.map((faction) => {
              const pct = summary?.percentages[faction] ?? 0;
              return (
                <div
                  key={faction}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: FACTION_THEME[faction].hex,
                  }}
                  className="transition-all duration-500"
                  title={`${faction}: ${pct}%`}
                />
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9aa0ae]">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Castles:{" "}
                <strong className="font-mono-tech text-[#ece4d4]">
                  {summary?.totalCastles ?? 0}
                </strong>
              </span>
              <span>
                Commanders Deployed:{" "}
                <strong className="font-mono-tech text-[#ece4d4]">
                  {(summary?.totalCommanders ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                Avg Strength:{" "}
                <strong className="font-mono-tech text-[#ece4d4]">
                  {summary ? `${Math.round(summary.avgStrength * 100)}%` : "—"}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tech ${
                  (summary?.bloodMoonCount ?? 0) > 0
                    ? "border-red-500/60 bg-red-500/20 text-red-200"
                    : "border-white/10 bg-white/5 text-[#8f96a6]"
                }`}
              >
                <Moon className="h-3 w-3 text-red-400" />
                Blood Moon: {summary?.bloodMoonCount ?? 0}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tech ${
                  (summary?.underAttackCount ?? 0) > 0
                    ? "border-amber-500/60 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-white/5 text-[#8f96a6]"
                }`}
              >
                <Flame className="h-3 w-3 text-amber-400" />
                Under Attack: {summary?.underAttackCount ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
