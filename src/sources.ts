import type { PullRequest } from "./metrics.js";

type Fetch = typeof fetch;

/**
 * Counts Linear issues completed since `since`. Optionally limited to one team (by key, e.g. "ENG"),
 * so a shared workspace doesn't count other teams' work. Follows pagination until every page is read.
 */
export async function countCompletedIssues(opts: {
  apiKey: string;
  since: Date;
  teamKey?: string | undefined;
  fetch?: Fetch;
}): Promise<number> {
  const doFetch = opts.fetch ?? fetch;
  const query = `
    query Completed($filter: IssueFilter, $after: String) {
      issues(first: 100, after: $after, filter: $filter) {
        nodes { id }
        pageInfo { hasNextPage endCursor }
      }
    }`;
  const filter: Record<string, unknown> = { completedAt: { gte: opts.since.toISOString() } };
  if (opts.teamKey) filter.team = { key: { eq: opts.teamKey } };

  let total = 0;
  let after: string | null = null;
  do {
    const res = await doFetch("https://api.linear.app/graphql", {
      method: "POST",
      headers: { Authorization: opts.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { filter, after } }),
    });
    if (!res.ok) throw new Error(`Linear request failed: HTTP ${res.status}`);
    const body = (await res.json()) as {
      data?: { issues: { nodes: { id: string }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } };
      errors?: { message: string }[];
    };
    if (body.errors?.length || !body.data) {
      throw new Error(`Linear query failed: ${body.errors?.map((e) => e.message).join("; ") ?? "no data"}`);
    }
    total += body.data.issues.nodes.length;
    after = body.data.issues.pageInfo.hasNextPage ? body.data.issues.pageInfo.endCursor : null;
  } while (after);
  return total;
}

/** Lists open pull requests for `owner/name`, following GitHub's Link header across pages. */
export async function listOpenPullRequests(opts: {
  token: string;
  repo: string;
  fetch?: Fetch;
}): Promise<PullRequest[]> {
  const doFetch = opts.fetch ?? fetch;
  const prs: PullRequest[] = [];
  let url: string | null = `https://api.github.com/repos/${opts.repo}/pulls?state=open&per_page=100`;
  while (url) {
    const res: Response = await doFetch(url, {
      headers: {
        Authorization: `Bearer ${opts.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!res.ok) throw new Error(`GitHub request failed: HTTP ${res.status}`);
    const page = (await res.json()) as { number: number; title: string; created_at: string; draft?: boolean }[];
    for (const pr of page) {
      prs.push({ number: pr.number, title: pr.title, createdAt: pr.created_at, draft: pr.draft ?? false });
    }
    url = nextLink(res.headers.get("link"));
  }
  return prs;
}

export function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match?.[1]) return match[1];
  }
  return null;
}
