import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { buildPrompt, writeSummary } from "../src/summary.js";

const metrics = { completed: 1, openPRs: 4, agingPRs: 2, agingDays: 2 };
const rating = { level: "LOW" as const, reasons: ["1 completed (below 8)"] };

const fakeClient = (reply: object | Error) => {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        create: async (params: Record<string, unknown>) => {
          calls.push(params);
          if (reply instanceof Error) throw reply;
          return reply;
        },
      },
    },
  } as unknown as Anthropic;
  return { client, calls };
};

describe("buildPrompt", () => {
  it("hands the model only numbers that were calculated in code", () => {
    expect(buildPrompt(metrics, rating)).toBe(
      [
        "Completed tickets in the last 7 days: 1",
        "Open pull requests: 4",
        "Pull requests open for more than 2 days: 2",
        "Delivery confidence (rule-based): LOW because 1 completed (below 8)",
      ].join("\n"),
    );
  });
});

describe("writeSummary", () => {
  it("returns the model's text and asks for server-side fallbacks", async () => {
    const { client, calls } = fakeClient({ stop_reason: "end_turn", content: [{ type: "text", text: "Unblock the two aging PRs." }] });
    expect(await writeSummary(metrics, rating, { client })).toBe("Unblock the two aging PRs.");
    expect(calls[0]).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", betas: ["server-side-fallback-2026-07-01"] });
  });

  it("returns null on a refusal, so the numbers still go out", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", stop_details: { category: null }, content: [] });
    expect(await writeSummary(metrics, rating, { client })).toBeNull();
  });

  it("returns null when the API call fails", async () => {
    const { client } = fakeClient(new Error("network down"));
    expect(await writeSummary(metrics, rating, { client })).toBeNull();
  });
});
