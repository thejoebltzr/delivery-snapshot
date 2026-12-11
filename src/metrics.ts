// Everything in this file is plain arithmetic. The model never sees raw data and never produces a number.

export type PullRequest = { number: number; title: string; createdAt: string; draft: boolean };

export type Metrics = {
  completed: number;
  openPRs: number;
  agingPRs: number;
  /** Age in days after which an open PR counts as aging. */
  agingDays: number;
};

export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";

export type Confidence = { level: ConfidenceLevel; reasons: string[] };

/**
 * Thresholds for the confidence rule. LOW wins over MEDIUM: one bad signal is enough to flag the week.
 * The defaults suit a small team shipping roughly ten tickets a week; tune them to your own throughput.
 */
export type Thresholds = {
  lowBelowCompleted: number;
  lowAtAgingPRs: number;
  mediumBelowCompleted: number;
  mediumAtAgingPRs: number;
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  lowBelowCompleted: 8,
  lowAtAgingPRs: 3,
  mediumBelowCompleted: 12,
  mediumAtAgingPRs: 2,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function isAging(pr: PullRequest, now: Date, agingDays: number): boolean {
  return now.getTime() - new Date(pr.createdAt).getTime() > agingDays * DAY_MS;
}

export function computeMetrics(
  input: { completed: number; pullRequests: PullRequest[]; now: Date; agingDays?: number; includeDrafts?: boolean },
): Metrics {
  const agingDays = input.agingDays ?? 2;
  const prs = input.includeDrafts ? input.pullRequests : input.pullRequests.filter((pr) => !pr.draft);
  return {
    completed: input.completed,
    openPRs: prs.length,
    agingPRs: prs.filter((pr) => isAging(pr, input.now, agingDays)).length,
    agingDays,
  };
}

export function confidence(m: Metrics, t: Thresholds = DEFAULT_THRESHOLDS): Confidence {
  const low: string[] = [];
  if (m.completed < t.lowBelowCompleted) low.push(`${m.completed} completed (below ${t.lowBelowCompleted})`);
  if (m.agingPRs >= t.lowAtAgingPRs) low.push(`${m.agingPRs} aging PRs (${t.lowAtAgingPRs} or more)`);
  if (low.length) return { level: "LOW", reasons: low };

  const medium: string[] = [];
  if (m.completed < t.mediumBelowCompleted) medium.push(`${m.completed} completed (below ${t.mediumBelowCompleted})`);
  if (m.agingPRs >= t.mediumAtAgingPRs) medium.push(`${m.agingPRs} aging PRs (${t.mediumAtAgingPRs} or more)`);
  if (medium.length) return { level: "MEDIUM", reasons: medium };

  return { level: "HIGH", reasons: [] };
}
