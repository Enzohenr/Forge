import test from "node:test";
import assert from "node:assert/strict";
import { createForgeHost } from "../adapters/host/bootstrap.mjs";

const hostToken = "forge-e2e-local-api-token-with-32-characters";
const archive = Buffer.from(
  "UEsDBBQACAAIADKFjF0AAAAAAAAAAAAAAAARAAAAZm9yZ2UtcmVzdWx0Lmpzb25VkMFuwzAIhu95il8+J1N37VPsPlUVtUmK6tqRId2qqu8+2dmW7YKAH/4P8egAx5/sF5OcjhLcHm4uPEaZzjbsdq+uryNGevlWa7oJamSL1v4pZn/hsLb9mdLE4ThK5Kq+H1YbVmtlBwCPFgGX6Mr/wZLmxYYbRQlUL2uubXYDzqTKwTXh2QErgorJSN7+UKNcxZrNxnZvPyzkFO970MTJ8PuKHnPJNwlc4ClG7VF4ziqWyx0fRYwVlAIW5TL4HHhbBRVGEKVT5PBS7zt0z+4LUEsHCNJVEKLQAAAAagEAAFBLAQItAxQACAAIADKFjF3SVRCi0AAAAGoBAAARAAAAAAAAAAAAIACkgQAAAABmb3JnZS1yZXN1bHQuanNvblBLBQYAAAAAAQABAD8AAAAPAQAAAAA=",
  "base64"
);
const preflightResult = {
  execution_id: "preflight-001",
  task_id: "task-001",
  status: "blocked",
  changed_files: [],
  tests: [{ name: "preflight-input-validation", status: "passed" }],
  artifacts: [],
  limitations: [
    "Preflight only: agent execution, provider calls, repository writes and user-code execution are disabled."
  ]
};

function jsonResponse(body) {
  return {
    ok: true, status: 200,
    async json() { return body; }
  };
}

const run = {
  id: 48999094598,
  display_title: "Forge execution: preflight-001",
  head_branch: "main",
  created_at: "2026-12-12T16:41:38Z",
  status: "completed",
  conclusion: "success",
  html_url: "https://github.com/Enzohenr/Forge/actions/runs/48999094598"
};

test("real Host API retrieves and validates a completed GitHub preflight artifact without dispatch", async () => {
  const calls = [];
  const record = {
    execution_id: "preflight-001",
    task_id: "task-001",
    state: "queued",
    workflow_id: "execution-preflight.yml",
    ref: "main",
    dispatched_at: "2026-12-12T16:41:31.000Z"
  };
  const entries = new Map([["github-actions:preflight-001", record]]);
  const store = {
    async get(key) { return entries.get(key) ?? null; },
    async set(key, value) { entries.set(key, structuredClone(value)); },
    async createIfAbsent(key, value) {
      if (entries.has(key)) return { created: false, value: entries.get(key) };
      entries.set(key, structuredClone(value));
      return { created: true, value };
    }
  };
  const githubFetch = async (input, options = {}) => {
    const url = new URL(input);
    calls.push({ method: options.method ?? "GET", pathname: url.pathname });
    assert.equal(options.method ?? "GET", "GET", "test must never dispatch, cancel, or write to GitHub");
    if (url.pathname.endsWith("/actions/workflows/execution-preflight.yml/runs")) {
      return jsonResponse({ workflow_runs: [run] });
    }
    if (url.pathname === "/repos/Enzohenr/Forge/actions/runs/48999094598/artifacts") {
      return jsonResponse({ artifacts: [{
        id: 16626913383,
        name: "forge-result-preflight-001",
        expired: false
      }] });
    }
    if (url.pathname === "/repos/Enzohenr/Forge/actions/artifacts/16626913383/zip") {
      return {
        ok: true, status: 200,
        async arrayBuffer() {
          return archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength);
        }
      };
    }
    throw new Error(`unexpected_github_request_${url.pathname}`);
  };

  const app = await createForgeHost({
    loadConfig: async () => ({
      execution: {
        mode: "github_actions",
        runtime_enabled: false,
        adapters: { github_actions: { enabled: true } }
      }
    }),
    tokenProvider: async () => "test-github-token",
    hostToken,
    repository: "Enzohenr/Forge",
    workflowId: "execution-preflight.yml",
    fetch: githubFetch,
    store,
    clock: () => Date.parse("2026-12-12T17:00:00Z")
  });

  const address = await app.start();
  const base = `http://${address.host}:${address.port}`;
  try {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok", service: "forge-host" });

    const denied = await fetch(`${base}/v1/executions/preflight-001/result`, { method: "POST" });
    assert.equal(denied.status, 401);

    const response = await fetch(`${base}/v1/executions/preflight-001/result`, {
      method: "POST",
      headers: { authorization: `Bearer ${hostToken}` }
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.status, "available");
    assert.equal(payload.run_id, 48999094598);
    assert.deepEqual(payload.result, preflightResult);

    const persisted = entries.get("github-actions:preflight-001");
    assert.equal(persisted.state, "succeeded");
    assert.deepEqual(persisted.result, preflightResult);
    assert.equal(typeof persisted.result_collected_at, "string");

    assert.deepEqual(calls.map((call) => call.pathname), [
      "/repos/Enzohenr/Forge/actions/workflows/execution-preflight.yml/runs",
      "/repos/Enzohenr/Forge/actions/runs/48999094598/artifacts",
      "/repos/Enzohenr/Forge/actions/artifacts/16626913383/zip"
    ]);
    assert.ok(calls.every((call) => call.method === "GET"));
  } finally {
    await app.stop();
  }
});
