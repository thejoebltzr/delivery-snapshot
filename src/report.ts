import type Anthropic from "@anthropic-ai/sdk";
import { computeMetrics, confidence, DEFAULT_THRESHOLDS, type Thresholds } from "./metrics.js";
import { formatSnapshot, postToSlack } from "./slack.js";
import { countCompletedIssues, listOpenPullRequests } from "./sources.js";
import { writeSummary } from "./summary.js";

export type ReportConfig = {
  linearApiKey: string;
  linearTeamKey?: string | undefined;
  githubToken: string;
  /** owner/name */
  githubRepo: string;
  slackWebhookUrl?: string | undefined;
  agingDays?: number;
  thresholds?: Thresholds;
  model?: string | undefined;
  /** Print the message instead of posting it. */
  dryRun?: boolean;
};

/** One run: fetch, count, rate, summarise, post. Each step is a separate function so it can be tested alone. */
export async function runReport(
  config: ReportConfig,
  deps: { fetch?: typeof fetch; anthropic?: Anthropic; now?: Date } = {},
): Promise<string> {
  const now = deps.now ?? new Date();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [completed, pullRequests] = await Promise.all([
    countCompletedIssues({ apiKey: config.linearApiKey, since, teamKey: config.linearTeamKey, ...(deps.fetch && { fetch: deps.fetch }) }),
    listOpenPullRequests({ token: config.githubToken, repo: config.githubRepo, ...(deps.fetch && { fetch: deps.fetch }) }),
  ]);

  const metrics = computeMetrics({ completed, pullRequests, now, agingDays: config.agingDays ?? 2 });
  const rating = confidence(metrics, config.thresholds ?? DEFAULT_THRESHOLDS);
  const summary = await writeSummary(metrics, rating, {
    ...(deps.anthropic && { client: deps.anthropic }),
    ...(config.model && { model: config.model }),
  });
  const message = formatSnapshot(metrics, rating, summary);

  if (config.dryRun || !config.slackWebhookUrl) {
    console.log(message);
  } else {
    await postToSlack(config.slackWebhookUrl, message, deps.fetch);
  }
  return message;
}
