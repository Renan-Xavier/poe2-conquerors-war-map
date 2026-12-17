import { NextRequest, NextResponse } from "next/server";
import { loadFallbackLatestSnapshot } from "@/lib/history";
import { DEFAULT_LEAGUE_SLUG, resolveLeague } from "@/lib/leagues";
import { fetchLiveCastles, summarizeSnapshot } from "@/lib/poe-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawLeague = request.nextUrl.searchParams.get("league");
  const isManualRefresh = request.nextUrl.searchParams.get("refresh") === "1";
  const league = resolveLeague(rawLeague ?? DEFAULT_LEAGUE_SLUG);

  if (!league) {
    return NextResponse.json(
      { error: "Invalid league parameter. Use: conquerors, ssf, hc, or hc-ssf." },
      { status: 400 }
    );
  }

  try {
    const { snapshot, summary, cacheMaxAgeSec } = await fetchLiveCastles(league);
    // Keep Vercel Edge TTL aligned with GGG's remaining max-age (capped at 120s, or 30s on manual refresh)
    const edgeTtl = isManualRefresh ? Math.min(30, cacheMaxAgeSec) : Math.min(120, cacheMaxAgeSec);
    const nextRefreshSec = Math.min(300, Math.max(20, cacheMaxAgeSec + 5));

    return NextResponse.json(
      { snapshot, summary, stale: false, nextRefreshSec },
      {
        status: 200,
        headers: {
          "Cache-Control": `public, max-age=0, s-maxage=${edgeTtl}, stale-while-revalidate=30`,
        },
      }
    );
  } catch (err) {
    const fallback = await loadFallbackLatestSnapshot(league.slug);
    if (fallback) {
      return NextResponse.json(
        {
          snapshot: fallback,
          summary: summarizeSnapshot(fallback),
          stale: true,
          nextRefreshSec: 60,
          error: err instanceof Error ? err.message : "Live GGG API unreachable; serving cached snapshot.",
        },
        { status: 200, headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } }
      );
    }

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to fetch live castle state from GGG API.",
      },
      { status: 502 }
    );
  }
}
