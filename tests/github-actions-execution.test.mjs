import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubActionsExecutionAdapter } from "../adapters/github/actions-execution.mjs";

function setup({ dispatchEnabled = true, runs = [], artifact = null, dispatchError = false } = {}) {
  const records = new Map();
  const calls = { dispatch: [], cancel: [] };
  const store = {
    async get(key) { return records.get(key) ?? null; },
    async set(key, value) { records.set(key, structuredClone(value)); },
    async createIfAbsent(key, value) {
      if (records.has(key)) return { created: false, value: structuredClone(records.get(key)) };
      records.set(key, structuredClone(value));
      return { created: true, value: structuredClone(value) };
    }
  };
  const github = {
    async dispatchWorkflow(args) {
      calls.dispatch.push(args);
      if (dispatchError) throw new Error("transport failure");
    },
    async listWorkflowRuns() { return { workflow_runs: runs }; },
    async cancelWorkflowRun(args) { calls.cancel.push(args); },
    async getExecutionArtifact() { return artifact; }
  };
  const adapter = createGitHubActionsExecutionAdapter({
    github, store, repository: "owner/repo", workflowId: "forge-agent.yml",
    ref: "main", dispatchEnabled, clock: () => Date.parse("2026-12-12T12:00:00Z")
  });
  return { adapter, calls, records };
}

const request = {
  execution_id: "exec-123",
  task_id: "task-42",
  authorization: { approved: true, actor: "maintainer", timestamp: "2026-12-12T11:59:00Z" }
};

test("dispatch is disabled by default and makes no API call", async () => {
  const { adapter, calls } = setup({ dispatchEnabled: false });
  assert.equal((await adapter.start(request)).reason, "github_actions_dispatch_disabled");
  assert.equal(calls.dispatch.length, 0);
});

test("start dispatches only an authorized minimal workflow envelope", async () => {
  const { adapter, calls } = setup();
  const result = await adapter.start(request);
  assert.equal(result.status, "accepted");
  assert.equal(calls.dispatch.length, 1);
  assert.deepEqual(calls.dispatch[0].inputs, {
    forge_execution_id: "exec-123", forge_task_id: "task-42"
  });
});

test("start rejects missing authorization and unsafe identifiers", async () => {
  const { adapter, calls } = setup();
  assert.equal((await adapter.start({ ...request, authorization: null })).reason, "execution_request_invalid");
  assert.equal((await adapter.start({ ...request, execution_id: "../other" })).reason, "execution_request_invalid");
  assert.equal(calls.dispatch.length, 0);
});

test("repeated execution IDs do not dispatch a second workflow", async () => {
  const { adapter, calls } = setup();
  await adapter.start(request);
  const duplicate = await adapter.start(request);
  assert.equal(duplicate.duplicate, true);
  assert.equal(calls.dispatch.length, 1);
});

test("uncertain dispatch failures are recorded and are not retried blindly", async () => {
  const { adapter, calls } = setup({ dispatchError: true });
  assert.equal((await adapter.start(request)).status, "unknown");
  assert.equal((await adapter.start(request)).duplicate, true);
  assert.equal(calls.dispatch.length, 1);
});

test("status correlates a workflow run by explicit display title", async () => {
  const run = {
    id: 88, display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "in_progress", html_url: "https://github.com/owner/repo/actions/runs/88"
  };
  const { adapter } = setup({ runs: [run] });
  await adapter.start(request);
  const status = await adapter.getStatus({ execution_id: "exec-123" });
  assert.equal(status.status, "running");
  assert.equal(status.run_id, 88);
});

test("status fails closed when run correlation is ambiguous", async () => {
  const base = {
    display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "queued"
  };
  const { adapter } = setup({ runs: [{ ...base, id: 1 }, { ...base, id: 2 }] });
  await adapter.start(request);
  assert.equal((await adapter.getStatus({ execution_id: "exec-123" })).reason, "workflow_run_correlation_ambiguous");
});

test("cancel requests cancellation only for a known active run", async () => {
  const run = {
    id: 88, display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "in_progress"
  };
  const { adapter, calls } = setup({ runs: [run] });
  await adapter.start(request);
  const result = await adapter.cancel({ execution_id: "exec-123" });
  assert.equal(result.status, "cancellation_requested");
  assert.equal(calls.cancel.length, 1);
});

test("result collection accepts only matching normalized execution artifacts", async () => {
  const run = {
    id: 88, display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "completed", conclusion: "success"
  };
  const artifact = {
    execution_id: "exec-123", task_id: "task-42", status: "succeeded",
    changed_files: [], tests: [], artifacts: [], limitations: []
  };
  const { adapter } = setup({ runs: [run], artifact });
  await adapter.start(request);
  const result = await adapter.collectResult({ execution_id: "exec-123" });
  assert.equal(result.status, "available");
  assert.equal(result.result.execution_id, "exec-123");
});

test("collected result is persisted and must match both execution and task IDs", async () => {
  const run = {
    id: 89, display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "completed", conclusion: "success"
  };
  const artifact = {
    execution_id: "exec-123", task_id: "task-42", status: "blocked",
    changed_files: [], tests: [{ name: "preflight-input-validation", status: "passed" }],
    artifacts: [], limitations: ["preflight only"]
  };
  const { adapter, records } = setup({ runs: [run], artifact });
  await adapter.start(request);
  const result = await adapter.collectResult({ execution_id: "exec-123" });
  assert.equal(result.status, "available");
  const saved = records.get("github-actions:exec-123");
  assert.equal(saved.state, "succeeded");
  assert.deepEqual(saved.result, artifact);
  assert.equal(typeof saved.result_collected_at, "string");

  const mismatch = setup({
    runs: [run],
    artifact: { ...artifact, task_id: "different-task" }
  });
  await mismatch.adapter.start(request);
  assert.equal((await mismatch.adapter.collectResult({ execution_id: "exec-123" })).status, "invalid");
});

test("concurrent starts reserve one execution ID and dispatch once", async () => {
  const { adapter, calls } = setup();
  const results = await Promise.all([adapter.start(request), adapter.start(request)]);
  assert.equal(calls.dispatch.length, 1);
  assert.equal(results.filter((item) => item.duplicate === false).length, 1);
  assert.equal(results.filter((item) => item.duplicate === true).length, 1);
});

test("waitForResult polls and collects a completed preflight automatically", async () => {
  const run = {
    id: 90, display_title: "Forge execution: exec-123", head_branch: "main",
    created_at: "2026-12-12T12:01:00Z", status: "completed", conclusion: "success"
  };
  const artifact = {
    execution_id: "exec-123", task_id: "task-42", status: "blocked",
    changed_files: [], tests: [], artifacts: [], limitations: ["preflight only"]
  };
  const { adapter } = setup({ runs: [run], artifact });
  await adapter.start(request);
  const result = await adapter.waitForResult({ execution_id: "exec-123" });
  assert.equal(result.status, "available");
  assert.equal(result.result.status, "blocked");
  assert.equal((await adapter.waitForResult({ execution_id: "exec-123", pollIntervalMs: 10 })).reason,
    "execution_polling_arguments_invalid");
});
