import { describe, expect, it } from "vitest";
import { parseContributions } from "../worker.js";

/* Minimal but faithful copy of the markup GitHub serves from
   /users/<user>/contributions: one <tool-tip> per cell carrying the human
   count, one element per cell carrying date/level, and the summary line. */
const fixture = `
  <p class="f4 text-normal">3,010 contributions in the last year</p>

  <tool-tip id="contribution-tip-1-1" for="contribution-day-component-1-1">7 contributions on November 23rd.</tool-tip>
  <tool-tip id="contribution-tip-1-2" for="contribution-day-component-1-2">0 contributions on November 24th.</tool-tip>
  <tool-tip id="contribution-tip-1-3" for="contribution-day-component-1-3">12 contributions on November 25th.</tool-tip>

  <td id="contribution-day-cell-1-1"
      data-date="2025-11-23" id="contribution-day-component-1-1" data-level="3"
      aria-selected="false"></td>
  <td id="contribution-day-cell-1-2"
      data-date="2025-11-24" id="contribution-day-component-1-2" data-level="0"
      aria-selected="false"></td>
  <td id="contribution-day-cell-1-3"
      data-date="2025-11-25" id="contribution-day-component-1-3" data-level="4"
      aria-selected="false"></td>
`;

describe("parseContributions", () => {
  it("returns the same total GitHub shows on the profile", () => {
    expect(parseContributions(fixture).total).toBe(3010);
  });

  it("reads per-day counts from the tooltips, not the colour bucket", () => {
    const { days } = parseContributions(fixture);

    expect(days).toHaveLength(3);
    expect(days.map((d) => d.count)).toEqual([7, 0, 12]);
    expect(days.map((d) => d.level)).toEqual([3, 0, 4]);
  });

  it("orders days chronologically regardless of markup order", () => {
    const { days, from, to } = parseContributions(fixture);

    expect(days.map((d) => d.date)).toEqual(["2025-11-23", "2025-11-24", "2025-11-25"]);
    expect(from).toBe("2025-11-23");
    expect(to).toBe("2025-11-25");
  });

  it("derives the streak from the day counts", () => {
    const { streak } = parseContributions(fixture);

    expect(streak.activeDays).toBe(2);
    expect(streak.longest).toBe(1);
    /* the last day is empty, which counts as "today isn't over yet" */
    expect(streak.current).toBe(1);
  });

  it("fails loudly when GitHub changes the markup, so the caller can fall back", () => {
    expect(() => parseContributions("<html><body>moved the calendar</body></html>")).toThrow();
  });
});
