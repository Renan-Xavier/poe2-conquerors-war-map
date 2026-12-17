"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, ExternalLink, Tv } from "lucide-react";
import { LEAGUES } from "@/lib/leagues";
import {
  buildOverlayPath,
  DEFAULT_OVERLAY_CONFIG,
  LAYOUT_DIMENSIONS,
  OVERLAY_LAYOUTS,
} from "@/lib/overlay";
import { KNOWN_FACTIONS } from "@/lib/theme";
import type { KnownFaction, LeagueSlug, OverlayConfig, OverlayLayout } from "@/lib/types";
import { OverlayView } from "./OverlayView";

interface OverlaySetupBuilderProps {
  initialLeague?: LeagueSlug;
}

type PreviewBackdrop = "checker" | "gameplay" | "light";

export function OverlaySetupBuilder({ initialLeague }: OverlaySetupBuilderProps) {
  const [config, setConfig] = useState<OverlayConfig>({
    ...DEFAULT_OVERLAY_CONFIG,
    league: initialLeague ?? DEFAULT_OVERLAY_CONFIG.league,
    layout: "full-hud",
  });
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>("gameplay");
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const relativePath = useMemo(() => buildOverlayPath(config), [config]);
  const fullUrl = origin ? `${origin}${relativePath}` : relativePath;

  const dims = LAYOUT_DIMENSIONS[config.layout];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure in insecure contexts
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0e] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href={`/?league=${config.league}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c89b3c] hover:text-[#f3d48a]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Live War Map
            </Link>
            <h1 className="font-display mt-2 flex items-center gap-2.5 text-2xl font-bold text-[#f2e7d0]">
              <Tv className="h-6 w-6 text-[#c89b3c]" />
              OBS & Twitch Overlay Builder
            </h1>
            <p className="mt-1 text-xs text-[#9aa0ae]">
              Customize a transparent live Browser Source HUD for your Path of Exile 2 stream.
              Updates automatically every 5 minutes.
            </p>
          </div>

          <a
            href={relativePath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#c89b3c]/50 bg-[#c89b3c]/15 px-3.5 py-2 text-xs font-semibold text-[#f3d48a] hover:bg-[#c89b3c]/25"
          >
            Open Raw Overlay <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls */}
          <section className="poe-panel space-y-4 rounded-xl p-5 lg:col-span-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#c89b3c]">
                League
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {LEAGUES.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, league: item.slug }))}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      config.league === item.slug
                        ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                        : "border-white/10 bg-white/[0.02] text-[#9aa0ae] hover:text-white"
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#c89b3c]">
                HUD Layout
              </label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {OVERLAY_LAYOUTS.map((layout: OverlayLayout) => (
                  <button
                    key={layout}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, layout }))}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                      config.layout === layout
                        ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                        : "border-white/10 bg-white/[0.02] text-[#9aa0ae] hover:text-white"
                    }`}
                  >
                    {LAYOUT_DIMENSIONS[layout].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#c89b3c]">
                Highlight Your Faction (Optional)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, faction: null }))}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    config.faction === null
                      ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                      : "border-white/10 text-[#9aa0ae]"
                  }`}
                >
                  None
                </button>
                {KNOWN_FACTIONS.map((f: KnownFaction) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, faction: f }))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      config.faction === f
                        ? "border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d48a]"
                        : "border-white/10 text-[#9aa0ae]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="overlay-account"
                className="block text-xs font-semibold uppercase tracking-wider text-[#c89b3c]"
              >
                Track Streamer / Guild Account (Optional)
              </label>
              <input
                id="overlay-account"
                type="text"
                value={config.account}
                onChange={(e) => setConfig((c) => ({ ...c, account: e.target.value }))}
                placeholder="e.g. ExileName#1234"
                className="mt-1.5 w-full rounded-lg border border-[#c89b3c]/30 bg-[#0d1017] px-3 py-2 font-mono-tech text-xs text-[#f2e7d0] placeholder-[#727a8a] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#c89b3c]">Opacity</span>
                  <span className="font-mono-tech text-[#ece4d4]">
                    {Math.round(config.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={config.opacity}
                  onChange={(e) => setConfig((c) => ({ ...c, opacity: Number(e.target.value) }))}
                  className="mt-1.5 w-full accent-[#c89b3c]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#c89b3c]">Scale</span>
                  <span className="font-mono-tech text-[#ece4d4]">{config.scale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.4}
                  step={0.05}
                  value={config.scale}
                  onChange={(e) => setConfig((c) => ({ ...c, scale: Number(e.target.value) }))}
                  className="mt-1.5 w-full accent-[#c89b3c]"
                />
              </div>
            </div>

            <div className="poe-gold-divider" />

            {/* Generated URL */}
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#f2e7d0]">OBS Browser Source URL</span>
                <span className="font-mono-tech text-[11px] text-[#c89b3c]">
                  Recommended: {Math.round(dims.width * config.scale)} ×{" "}
                  {Math.round(dims.height * config.scale)} px
                </span>
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  readOnly
                  value={fullUrl}
                  className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3 py-2 font-mono-tech text-[11px] text-[#d6cebd]"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#c89b3c] px-3.5 py-2 text-xs font-bold text-[#0a0b0e] hover:bg-[#e6be6a]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </section>

          {/* Live Preview */}
          <section className="poe-panel flex flex-col rounded-xl p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#f2e7d0]">
                Live Transparent Preview
              </h2>
              <div className="inline-flex rounded-lg border border-white/10 bg-[#0d1017] p-1 text-[11px]">
                {(
                  [
                    ["gameplay", "Wraeclast Scene"],
                    ["checker", "Transparency Grid"],
                    ["light", "Bright Scene"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBackdrop(mode)}
                    className={`rounded px-2.5 py-1 ${
                      backdrop === mode ? "bg-[#232836] text-[#f3d48a]" : "text-[#9aa0ae]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="mt-3 flex min-h-[380px] flex-1 items-start justify-start overflow-auto rounded-xl border border-white/10 p-6"
              style={
                backdrop === "gameplay"
                  ? {
                      backgroundImage: "url('/images/hero-banner.jpg')",
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : backdrop === "checker"
                    ? {
                        backgroundColor: "#1a1d24",
                        backgroundImage:
                          "linear-gradient(45deg, #242833 25%, transparent 25%), linear-gradient(-45deg, #242833 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #242833 75%), linear-gradient(-45deg, transparent 75%, #242833 75%)",
                        backgroundSize: "20px 20px",
                        backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
                      }
                    : { backgroundColor: "#cbd5e1" }
              }
            >
              <OverlayView config={config} previewMode />
            </div>

            <div className="mt-4 rounded-lg border border-white/8 bg-[#0c0e14] p-3.5 text-xs text-[#b4bac6]">
              <div className="font-semibold text-[#e6be6a]">3-Step OBS Studio Setup</div>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                <li>
                  In OBS Studio, click <strong>+</strong> under <em>Sources</em> and choose{" "}
                  <strong>Browser</strong>.
                </li>
                <li>
                  Paste the URL above and set Width to{" "}
                  <code className="font-mono-tech text-[#f2e7d0]">
                    {Math.round(dims.width * config.scale)}
                  </code>{" "}
                  and Height to{" "}
                  <code className="font-mono-tech text-[#f2e7d0]">
                    {Math.round(dims.height * config.scale)}
                  </code>
                  .
                </li>
                <li>
                  Leave Custom CSS empty — the overlay renders natively with a transparent
                  background and refreshes every 5 minutes.
                </li>
              </ol>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
