import { describe, expect, it } from "vitest";
import { buildOverlayPath, parseOverlayConfig } from "../overlay";

describe("overlay config", () => {
  it("clamps out-of-range numbers and rejects invalid layouts/leagues", () => {
    const cfg = parseOverlayConfig({
      league: "../etc",
      layout: "xss",
      faction: "Invalid",
      opacity: "99",
      scale: "-2",
      account: "  Exile#1234  ",
    });

    expect(cfg).toEqual({
      league: "conquerors",
      layout: "compact-bar",
      faction: null,
      account: "Exile#1234",
      opacity: 1,
      scale: 0.75,
    });
  });

  it("round-trips valid config through URL query params", () => {
    const original = parseOverlayConfig({
      league: "hc-ssf",
      layout: "full-hud",
      faction: "Karui",
      account: "Streamer#7777",
      opacity: "0.85",
      scale: "1.2",
    });

    const path = buildOverlayPath(original);
    const search = Object.fromEntries(new URLSearchParams(path.split("?")[1]));
    expect(parseOverlayConfig(search)).toEqual(original);
  });
});
