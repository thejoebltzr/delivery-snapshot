import { runReport } from "./report.js";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See the README for the environment variables.`);
    process.exit(1);
  }
  return value;
}

const dryRun = process.argv.includes("--dry-run");

await runReport({
  linearApiKey: required("LINEAR_API_KEY"),
  linearTeamKey: process.env.LINEAR_TEAM_KEY || undefined,
  githubToken: required("GITHUB_TOKEN"),
  githubRepo: process.env.REPORT_REPO || required("GITHUB_REPOSITORY"),
  slackWebhookUrl: dryRun ? undefined : required("SLACK_WEBHOOK_URL"),
  agingDays: Number(process.env.AGING_DAYS || 2),
  model: process.env.CLAUDE_MODEL || undefined,
  dryRun,
});
