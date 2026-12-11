import Anthropic from "@anthropic-ai/sdk";
import type { Confidence, Metrics } from "./metrics.js";

export const DEFAULT_MODEL = "claude-opus-5-5";

const SYSTEM = `You write the weekly delivery summary for a software team's Slack channel.
You are given numbers that were already calculated in code. Treat them as facts.
- Never state a number that is not in the input, and never recalculate or "correct" one.
- Do not restate the confidence level; it is already shown above your text.
- Write at most 4 short sentences for engineers and their lead: what the numbers suggest, then the one action that would help most this week.
- Plain sentences only. No headings, no bullet points, no bold, no emoji.`;

export function buildPrompt(m: Metrics, c: Confidence): string {
  return [
    `Completed tickets in the last 7 days: ${m.completed}`,
    `Open pull requests: ${m.openPRs}`,
    `Pull requests open for more than ${m.agingDays} days: ${m.agingPRs}`,
    `Delivery confidence (rule-based): ${c.level}${c.reasons.length ? ` because ${c.reasons.join(" and ")}` : ""}`,
  ].join("\n");
}

/**
 * Asks Claude for a short read of the week. Returns null instead of throwing, so a model outage or a
 * refusal still lets the numbers go out. Server-side fallbacks are on: if a request is declined, the API
 * reruns it on a fallback model within the same call.
 */
export async function writeSummary(
  m: Metrics,
  c: Confidence,
  opts: { client?: Anthropic; model?: string } = {},
): Promise<string | null> {
  const client = opts.client ?? new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: opts.model ?? DEFAULT_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: SYSTEM,
      messages: [{ role: "user", content: buildPrompt(m, c) }],
    });
    if (response.stop_reason === "refusal") {
      console.error("Summary declined:", response.stop_details?.category ?? "no category");
      return null;
    }
    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("\n")
      .trim();
    return text || null;
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      console.error("Summary skipped: rate limited");
    } else if (error instanceof Anthropic.AuthenticationError) {
      console.error("Summary skipped: check ANTHROPIC_API_KEY");
    } else if (error instanceof Anthropic.APIError) {
      console.error(`Summary skipped: API error ${error.status}`, error.message);
    } else {
      console.error("Summary skipped:", error);
    }
    return null;
  }
}
