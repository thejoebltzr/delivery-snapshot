import { describe, expect, it } from "vitest";
import { computeMetrics, confidence, isAging, type PullRequest } from "../src/metrics.js";

const now = new Date("2026-02-13T08:00:00Z");
const pr = (n: number, ageDays: number, draft = false): PullRequest => ({
  number: n,
  title: `PR ${n}`,
  createdAt: new Date(now.getTime() - ageDays * 86_400_000).toISOString(),
  draft,
});

describe("isAging", () => {
  it("counts a PR as aging only once it is older than the threshold", () => {
    expect(isAging(pr(1, 2), now, 2)).toBe(false); // exactly two days is not over two days
    expect(isAging(pr(2, 2.01), now, 2)).toBe(true);
  });
});

describe("computeMetrics", () => {
  it("counts open and aging PRs and leaves drafts out by default", () => {
    const m = computeMetrics({ completed: 3, pullRequests: [pr(1, 5), pr(2, 1), pr(3, 9, true)], now });
    expect(m).toEqual({ completed: 3, openPRs: 2, agingPRs: 1, agingDays: 2 });
  });

  it("includes drafts when asked", () => {
    const m = computeMetrics({ completed: 3, pullRequests: [pr(1, 5), pr(3, 9, true)], now, includeDrafts: true });
    expect(m.openPRs).toBe(2);
    expect(m.agingPRs).toBe(2);
  });
});

describe("confidence", () => {
  const m = (completed: number, agingPRs: number) => ({ completed, openPRs: 5, agingPRs, agingDays: 2 });

  it("is LOW when either signal is bad, and says why", () => {
    expect(confidence(m(1, 2))).toEqual({ level: "LOW", reasons: ["1 completed (below 8)"] });
    expect(confidence(m(20, 3)).level).toBe("LOW");
  });

  it("is MEDIUM between the thresholds", () => {
    expect(confidence(m(10, 0)).level).toBe("MEDIUM");
    expect(confidence(m(20, 2)).level).toBe("MEDIUM");
  });

  it("is HIGH only when both signals are good", () => {
    expect(confidence(m(12, 1))).toEqual({ level: "HIGH", reasons: [] });
  });
});
