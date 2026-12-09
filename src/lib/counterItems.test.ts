import { describe, expect, it } from "vitest";
import { counterItems } from "../../constants";

describe("home-page counter tiles", () => {
  it("labels are unique — the tiles are keyed by text", () => {
    const labels = counterItems.map((item) => item.text);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("every tile points at a real https destination", () => {
    for (const item of counterItems) {
      expect(item.url, item.text).toMatch(/^https:\/\//);
    }
  });

  it("shows the rolling 12-month contribution figure, labelled honestly", () => {
    const tile = counterItems.find((item) => item.text === "Contributions");

    expect(tile, "Contributions tile is missing").toBeDefined();
    // must land on the profile calendar, which is what the number is read from
    expect(tile?.url).toContain("#contributions-calendar");
    expect(tile?.suffix).toBe("+");
    // the old label implied a pure commit count
    expect(counterItems.map((item) => item.text)).not.toContain("Git Commits");
  });

  it("live tiles ship a placeholder that fetchLiveStats replaces", () => {
    const live = ["Problems Solved", "Contributions", "Open-Source PRs"];
    for (const label of live) {
      const tile = counterItems.find((item) => item.text === label);
      expect(tile, `${label} tile is missing`).toBeDefined();
      expect(tile?.value, label).toBeGreaterThan(0);
    }
  });
});
