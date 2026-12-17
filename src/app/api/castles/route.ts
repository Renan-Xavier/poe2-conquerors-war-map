import { NextRequest, NextResponse } from "next/server";
import { loadFallbackLatestSnapshot } from "@/lib/history";
import { DEFAULT_LEAGUE_SLUG, resolveLeague } from "@/lib/leagues";
import { fetchLiveCastles, summarizeSnapshot } from "@/lib/poe-api";

export const runtime = "nodejs";

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
};

export async function GET(request: NextRequest) {
  const rawLeague = request.nextUrl.searchParams.get("league");
  const league = resolveLeague(rawLeague ?? DEFAULT_LEAGUE_SLUG);

  if (!league) {
    return NextResponse.json(
      { error: "Invalid league parameter. Use: conquerors, ssf, hc, or hc-ssf." },
      { status: 400 }
    );
  }

  try {
    const { snapshot, summary } = await fetchLiveCastles(league);
    return NextResponse.json(
      { snapshot, summary, stale: false },
      { status: 200, headers: CACHE_HEADERS }
    );
  } catch (err) {
    const fallback = await loadFallbackLatestSnapshot(league.slug);
    if (fallback) {
      return NextResponse.json(
        {
          snapshot: fallback,
          summary: summarizeSnapshot(fallback),
          stale: true,
          error: err instanceof Error ? err.message : "Live GGG API unreachable; serving cached snapshot.",
        },
        { status: 200, headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } }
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
