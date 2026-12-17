import { describe, expect, it } from "vitest";
import { buildGggCastlesUrl, getLeagueOrDefault, LEAGUES, resolveLeague } from "../leagues";

describe("leagues registry", () => {
  it("exposes all four official Conquerors leagues", () => {
    expect(LEAGUES.map((l) => l.slug)).toEqual(["conquerors", "ssf", "hc", "hc-ssf"]);
  });

  it("returns null for unknown or path-traversal slugs", () => {
    expect(resolveLeague("../etc")).toBeNull();
    expect(resolveLeague("standard")).toBeNull();
    expect(getLeagueOrDefault("unknown").slug).toBe("conquerors");
  });

  it("builds properly encoded GGG CDN URLs", () => {
    const hcSsf = resolveLeague("hc-ssf")!;
    expect(buildGggCastlesUrl(hcSsf)).toBe(
      "https://web.poecdn.com/api/endgame-castles/HC%20SSF%20Conquerors%20of%20Wraeclast"
    );
  });
});
