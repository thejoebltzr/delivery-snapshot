import { describe, expect, it } from "vitest";
import { formatSnapshot, toSlackMrkdwn } from "../src/slack.js";

describe("toSlackMrkdwn", () => {
  it("turns the Markdown that showed up raw in Slack into mrkdwn", () => {
    const input = "## Weekly Delivery Summary\n\n**Throughput is critically low** and a __review bottleneck__.";
    expect(toSlackMrkdwn(input)).toBe("*Weekly Delivery Summary*\n\n*Throughput is critically low* and a *review bottleneck*.");
  });

  it("converts links, bullets and strikethrough", () => {
    expect(toSlackMrkdwn("- see [PR 42](https://github.com/o/r/pull/42)")).toBe("• see <https://github.com/o/r/pull/42|PR 42>");
    expect(toSlackMrkdwn("~~old~~ new")).toBe("~old~ new");
  });

  it("escapes &, < and > so Slack doesn't read them as markup", () => {
    expect(toSlackMrkdwn("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });

  it("leaves code spans alone", () => {
    expect(toSlackMrkdwn("run `**not bold**` now")).toBe("run `**not bold**` now");
  });
});

describe("formatSnapshot", () => {
  const metrics = { completed: 1, openPRs: 4, agingPRs: 2, agingDays: 2 };
  const rating = { level: "LOW" as const, reasons: ["1 completed (below 8)"] };

  it("puts the code-calculated numbers first and the converted summary last", () => {
    const text = formatSnapshot(metrics, rating, "**Unblock** the two aging PRs.");
    expect(text).toContain("Delivery confidence → 🔴 *LOW*");
    expect(text).toContain("Aging PRs (over 2 days): 2");
    expect(text.endsWith("*Unblock* the two aging PRs.")).toBe(true);
  });

  it("still posts the numbers when there is no summary", () => {
    expect(formatSnapshot(metrics, rating, null)).toContain("No AI summary this week");
  });
});
