import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubReadAdapter } from "../adapters/github/read-only.mjs";

function response(data, { status = 200, link = null } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => name.toLowerCase() === "link" ? link : null },
    json: async () => data
  };
}

test("adapter uses GET only and normalizes repository and issue data", async () => {
  const calls = [];
  const adapter = createGitHubReadAdapter({
    token: "test-token",
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      if (String(url).endsWith("/repos/acme/app")) return response({ full_name: "acme/app", default_branch: "main", visibility: "private", archived: false, permissions: { pull: true } });
      return response({ id: 4, number: 7, title: "Task", state: "open", labels: [{ name: "type:task" }], assignees: [{ login: "dev" }], user: { login: "owner" }, html_url: "https://github.com/acme/app/issues/7" });
    }
  });
  assert.equal((await adapter.getRepository("acme/app")).default_branch, "main");
  const issue = await adapter.getIssue("acme/app", 7);
  assert.deepEqual(issue.labels, ["type:task"]);
  assert.deepEqual(issue.assignees, ["dev"]);
  assert.ok(calls.every((call) => call.options.method === "GET"));
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
});

test("adapter rejects non-repository URLs, invalid identifiers and non-GET access", async () => {
  const adapter = createGitHubReadAdapter({ fetchImpl: async () => response({}) });
  await assert.rejects(() => adapter.getRepository("../other/repo"));
  await assert.rejects(() => adapter.getIssue("acme/app", 0));
  await assert.rejects(() => adapter.getPullRequestChecks("acme/app", "not-a-sha"));
});

test("adapter fails closed on API errors", async () => {
  const adapter = createGitHubReadAdapter({ fetchImpl: async () => response({ message: "forbidden" }, { status: 403 }) });
  await assert.rejects(() => adapter.getRepository("acme/app"), /HTTP 403/);
});

test("pagination limit never returns a silently truncated collection", async () => {
  const adapter = createGitHubReadAdapter({
    fetchImpl: async () => response([{ number: 1 }], { link: '<https://api.github.com/repos/acme/app/issues?page=2>; rel="next"' })
  });
  await assert.rejects(() => adapter.listIssues("acme/app", { maxPages: 1 }), /result is incomplete/);
});
