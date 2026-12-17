import { OverlaySetupBuilder } from "@/components/OverlaySetupBuilder";
import { getLeagueOrDefault } from "@/lib/leagues";

interface OverlaySetupPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function OverlaySetupPage({ searchParams }: OverlaySetupPageProps) {
  const params = await searchParams;
  const rawLeague = Array.isArray(params.league) ? params.league[0] : params.league;
  const league = getLeagueOrDefault(rawLeague).slug;

  return <OverlaySetupBuilder initialLeague={league} />;
}
