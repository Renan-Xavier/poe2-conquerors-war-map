import { describe, expect, it } from "vitest";
import { sanitizeHistoryStats } from "../history";

describe("history stats sanitizer", () => {
  it("normalizes arrays and partial stats objects cleanly", () => {
    expect(sanitizeHistoryStats([])).toEqual({
      heatmap: {},
      topConquerors: {},
      factionTimeline: [],
      totalCapturesRecorded: 0,
    });

    expect(sanitizeHistoryStats({ heatmap: { "1": 3 } })).toEqual({
      heatmap: { "1": 3 },
      topConquerors: {},
      factionTimeline: [],
      totalCapturesRecorded: 0,
    });
  });
});
