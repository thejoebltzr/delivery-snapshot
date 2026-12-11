# delivery-snapshot

[![test](https://github.com/thejoebltzr/delivery-snapshot/actions/workflows/test.yml/badge.svg)](https://github.com/thejoebltzr/delivery-snapshot/actions/workflows/test.yml)

**Numbers from code, words from the model.** A weekly Slack post that says how delivery is going: tickets completed in Linear, open and aging pull requests in GitHub, a confidence level, and a short summary written by Claude.

It rebuilds an internal bot I ran for a client team in 2026, from scratch, with fake data in the demo. **No client code.** More about the bot and how I build with AI: [thejoebaltazar.com/work/delivery-bot](https://thejoebaltazar.com/work/delivery-bot).

```
$ pnpm demo

📊 *Weekly Delivery Snapshot*

Delivery confidence → 🔴 *LOW*

Completed: 1
Open PRs: 4
Aging PRs (over 2 days): 2

*Throughput is low*: one ticket finished while 4 PRs wait. The 2 PRs older than two days
point to a *review bottleneck*. Unblock those two this week.
```

## The decision

A status update is only useful if its numbers are right, so the model never counts anything.

| Step | Who does it | File |
|---|---|---|
| Completed tickets (last 7 days, optionally one team) | Linear GraphQL API, paginated | `src/sources.ts` |
| Open PRs, drafts left out | GitHub REST API, paginated | `src/sources.ts` |
| Aging PRs (open longer than 2 days) | Code | `src/metrics.ts` |
| Confidence: LOW, MEDIUM or HIGH, with reasons | Code, fixed thresholds | `src/metrics.ts` |
| A few sentences on what it means and what to do | Claude (`claude-opus-5-5`) | `src/summary.ts` |
| Slack formatting | Code | `src/slack.ts` |

The model gets only the finished numbers and is told not to state any other number. If the API call fails or is declined, the post still goes out with the numbers and a note that there is no summary this week. Server-side refusal fallbacks are turned on, so a declined request is retried on a fallback model in the same call.

## What the first version got wrong

The original bot posted the model's reply as-is. Models write Markdown, Slack doesn't render it, and the channel saw `## Weekly Delivery Summary` and `**review bottleneck**`. `toSlackMrkdwn()` converts headings, bold, links, bullets and strikethrough to Slack's mrkdwn, escapes `&`, `<` and `>`, and leaves code spans alone. The prompt also asks for plain sentences, but the converter is what makes it safe either way.

Other fixes over the original:

- The Linear query can be limited to one team. It used to count every completed issue in the workspace.
- Both APIs are paginated. The original read only the first 100 issues and the first 30 PRs.
- Draft PRs don't count as waiting for review.
- The confidence level says why, so the summary can refer to the actual reason.
- A failed Linear query throws instead of quietly reporting zero.

## Run it

```bash
pnpm install
pnpm test     # 20 tests, no network
pnpm demo     # the full pipeline with fake data, prints instead of posting
```

Against real data:

```bash
export LINEAR_API_KEY=...        # Linear personal API key
export GITHUB_TOKEN=...          # read access to the repo
export REPORT_REPO=owner/name
export ANTHROPIC_API_KEY=...     # or sign in once with `ant auth login`
pnpm report --dry-run            # prints the message
SLACK_WEBHOOK_URL=... pnpm report
```

Optional: `LINEAR_TEAM_KEY` (e.g. `ENG`), `AGING_DAYS` (default 2), `CLAUDE_MODEL`.

## Schedule it

`.github/workflows/weekly-report.yml` runs every Friday at 08:00 UTC and can be started by hand. It does nothing until you set the repository variable `REPORT_ENABLED` to `true`. Add the secrets `ANTHROPIC_API_KEY`, `LINEAR_API_KEY` and `SLACK_WEBHOOK_URL`, plus the variable `REPORT_REPO`. To report on another private repo, add a fine-grained token with read access as `REPORT_GITHUB_TOKEN`.

## License

MIT
