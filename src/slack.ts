import type { Confidence, Metrics } from "./metrics.js";

const EMOJI: Record<Confidence["level"], string> = { HIGH: "🟢", MEDIUM: "🟡", LOW: "🔴" };

/**
 * Slack's mrkdwn is not Markdown: bold is *one* asterisk, there are no headings, and links are <url|text>.
 * Models write Markdown by habit, so the post showed raw ## and ** until this conversion existed.
 * Code spans are left untouched; &, < and > are escaped first, as Slack requires.
 */
export function toSlackMrkdwn(markdown: string): string {
  const parts = markdown.split(/(`[^`\n]*`)/g);
  return parts
    .map((part, i) => (i % 2 === 1 ? part : convertProse(part)))
    .join("")
    .trim();
}

function convertProse(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm, "*$1*") // headings → bold line
    .replace(/\*\*(.+?)\*\*/g, "*$1*") // **bold** → *bold*
    .replace(/__(.+?)__/g, "*$1*") // __bold__ → *bold*
    .replace(/~~(.+?)~~/g, "~$1~") // ~~strike~~ → ~strike~
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "<$2|$1>") // [text](url) → <url|text>
    .replace(/^(\s*)[-*+]\s+/gm, "$1• "); // bullets
}

export function formatSnapshot(m: Metrics, c: Confidence, summary: string | null): string {
  const lines = [
    "📊 *Weekly Delivery Snapshot*",
    "",
    `Delivery confidence → ${EMOJI[c.level]} *${c.level}*`,
    "",
    `Completed: ${m.completed}`,
    `Open PRs: ${m.openPRs}`,
    `Aging PRs (over ${m.agingDays} days): ${m.agingPRs}`,
    "",
    summary ? toSlackMrkdwn(summary) : "_No AI summary this week. The numbers above are still current._",
  ];
  return lines.join("\n");
}

/** Posts to a Slack incoming webhook. Webhooks render mrkdwn in `text` by default. */
export async function postToSlack(webhookUrl: string, text: string, doFetch: typeof fetch = fetch): Promise<void> {
  const res = await doFetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Slack webhook failed: HTTP ${res.status}`);
}
