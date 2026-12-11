// Runs the whole pipeline with fake data and no network: fake Linear, fake GitHub, a fake Claude reply
// written in Markdown (the way models tend to write), and the Slack message it turns into.
import type Anthropic from "@anthropic-ai/sdk";
import { runReport } from "../src/report.js";
import { toSlackMrkdwn } from "../src/slack.js";

const now = new Date("2026-02-13T08:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

const fakeFetch: typeof fetch = async (input) => {
  const url = String(input);
  if (url.includes("linear.app")) {
    return Response.json({ data: { issues: { nodes: [{ id: "a" }], pageInfo: { hasNextPage: false, endCursor: null } } } });
  }
  return Response.json([
    { number: 41, title: "Refund flow", created_at: daysAgo(5), draft: false },
    { number: 42, title: "Menu sync", created_at: daysAgo(3), draft: false },
    { number: 43, title: "Copy fix", created_at: daysAgo(1), draft: false },
    { number: 44, title: "Report export", created_at: daysAgo(0.5), draft: false },
  ]);
};

const modelMarkdown =
  "## Weekly Delivery Summary\n\n**Throughput is low**: one ticket finished while 4 PRs wait. " +
  "The 2 PRs older than two days point to a **review bottleneck**. Unblock those two this week.";

const fakeAnthropic = {
  beta: { messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: modelMarkdown }] }) } },
} as unknown as Anthropic;

console.log("What the model wrote (Markdown):\n");
console.log(modelMarkdown);
console.log("\nThe same text after toSlackMrkdwn():\n");
console.log(toSlackMrkdwn(modelMarkdown));
console.log("\nThe full message (dry run, nothing is posted):\n");
await runReport(
  { linearApiKey: "fake", githubToken: "fake", githubRepo: "demo/app", dryRun: true },
  { fetch: fakeFetch, anthropic: fakeAnthropic, now },
);
