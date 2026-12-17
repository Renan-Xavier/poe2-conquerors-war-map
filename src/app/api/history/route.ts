import { NextRequest, NextResponse } from "next/server";
import { loadLeagueHistory } from "@/lib/history";
import { DEFAULT_LEAGUE_SLUG, resolveLeague } from "@/lib/leagues";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rawLeague = request.nextUrl.searchParams.get("league");
  const league = resolveLeague(rawLeague ?? DEFAULT_LEAGUE_SLUG);

  if (!league) {
    return NextResponse.json(
      { error: "Invalid league parameter. Use: conquerors, ssf, hc, or hc-ssf." },
      { status: 400 }
    );
  }

  const bundle = await loadLeagueHistory(league.slug);
  return NextResponse.json(bundle, {
    status: 200,
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=120",
    },
  });
}
