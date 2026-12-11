import { describe, expect, it } from "vitest";
import { countCompletedIssues, listOpenPullRequests, nextLink } from "../src/sources.js";

describe("countCompletedIssues", () => {
  it("follows Linear pagination and filters by team", async () => {
    const bodies: unknown[] = [];
    const pages = [
      { nodes: [{ id: "1" }, { id: "2" }], pageInfo: { hasNextPage: true, endCursor: "c1" } },
      { nodes: [{ id: "3" }], pageInfo: { hasNextPage: false, endCursor: null } },
    ];
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return Response.json({ data: { issues: pages.shift() } });
    }) as unknown as typeof fetch;

    const n = await countCompletedIssues({ apiKey: "k", since: new Date("2026-02-06T00:00:00Z"), teamKey: "ENG", fetch: fakeFetch });
    expect(n).toBe(3);
    expect(bodies).toMatchObject([
      { variables: { after: null, filter: { team: { key: { eq: "ENG" } }, completedAt: { gte: "2026-02-06T00:00:00.000Z" } } } },
      { variables: { after: "c1" } },
    ]);
  });

  it("fails loudly on a GraphQL error instead of reporting zero", async () => {
    const fakeFetch = (async () => Response.json({ errors: [{ message: "bad key" }] })) as unknown as typeof fetch;
    await expect(countCompletedIssues({ apiKey: "k", since: new Date(), fetch: fakeFetch })).rejects.toThrow("bad key");
  });
});

describe("listOpenPullRequests", () => {
  it("reads every page via the Link header", async () => {
    const fakeFetch = (async (url: string) => {
      if (url.includes("page=2")) return Response.json([{ number: 2, title: "b", created_at: "2026-02-01T00:00:00Z" }]);
      return Response.json([{ number: 1, title: "a", created_at: "2026-02-01T00:00:00Z", draft: true }], {
        headers: { link: '<https://api.github.com/repos/o/r/pulls?state=open&per_page=100&page=2>; rel="next"' },
      });
    }) as unknown as typeof fetch;

    const prs = await listOpenPullRequests({ token: "t", repo: "o/r", fetch: fakeFetch });
    expect(prs.map((p) => [p.number, p.draft])).toEqual([[1, true], [2, false]]);
  });
});

describe("nextLink", () => {
  it("returns null when there is no next page", () => {
    expect(nextLink('<https://x/?page=1>; rel="prev"')).toBeNull();
    expect(nextLink(null)).toBeNull();
  });
});
