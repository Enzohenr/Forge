import test from "node:test";
import assert from "node:assert/strict";
import { createProviderRegistry } from "../adapters/providers/contract.mjs";
import { createMockValidationAdapter, createMockWorkspaceAdapter, runAgentExecution } from "../core/runtime/agent-runtime.mjs";
import { createMockWorkspaceBackend, createWorkspaceManager } from "../core/runtime/workspace-manager.mjs";

const request = {
  execution_id: "runtime-1",
  task_id: "issue-42",
  profile_id: "developer",
  provider: "mock",
  model: "model-a",
  budget: { max_steps: 4, timeout_minutes: 2 },
  authorization: { approved: true, actor: "owner", timestamp: "2026-12-12T10:00:00Z" }
};
const config = { providers: { mock: { enabled: true, models: ["model-a"] } } };
const workspaceAdapter = createMockWorkspaceAdapter();
const validationAdapter = createMockValidationAdapter();
const registry = createProviderRegistry({
  mock: { execute: async ({ context }) => {
    assert.equal(context.workspace.mode, "simulation");
    return { status: "succeeded", changed_files: ["src/example.js"], tests: [] };
  } }
});
const clock = (() => { let value = Date.parse("2026-12-12T10:00:00Z"); return () => value += 1000; })();

test("runtime orchestrates a simulated provider and validation, then disposes workspace", async () => {
  const result = await runAgentExecution({
    request, config, registry, workspaceAdapter, validationAdapter,
    runtimeEnabled: true, clock
  });
  assert.equal(result.status, "succeeded");
  assert.deepEqual(result.changed_files, ["src/example.js"]);
  assert.equal(result.tests[0].status, "passed");
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
  assert.ok(result.started_at);
  assert.ok(result.finished_at);
});

test("runtime is disabled by default and does not create a workspace", async () => {
  const result = await runAgentExecution({ request, config, registry, workspaceAdapter, validationAdapter });
  assert.equal(result.status, "blocked");
  assert.equal(result.error, "runtime_execution_disabled");
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
});

test("runtime blocks unauthorized requests before workspace preparation", async () => {
  const result = await runAgentExecution({
    request: { ...request, authorization: { approved: false } },
    config, registry, workspaceAdapter, validationAdapter, runtimeEnabled: true
  });
  assert.equal(result.status, "blocked");
  assert.equal(result.error, "human_authorization_missing");
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
});

test("runtime blocks unconfigured providers and missing adapters", async () => {
  const disabled = await runAgentExecution({
    request, config: { providers: { mock: { enabled: false, models: ["model-a"] } } },
    registry, workspaceAdapter, validationAdapter, runtimeEnabled: true
  });
  assert.equal(disabled.error, "provider_disabled");
  const missing = await runAgentExecution({
    request, config, registry: createProviderRegistry(), workspaceAdapter, validationAdapter, runtimeEnabled: true
  });
  assert.equal(missing.error, "provider_adapter_unavailable");
});

test("runtime marks a run incomplete when validation does not pass", async () => {
  const result = await runAgentExecution({
    request, config, registry, workspaceAdapter,
    validationAdapter: createMockValidationAdapter({ status: "failed" }),
    runtimeEnabled: true, clock
  });
  assert.equal(result.status, "incomplete");
  assert.ok(result.limitations.includes("validation_not_passed"));
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
});

test("runtime cleans up workspace after provider failure", async () => {
  const failingRegistry = createProviderRegistry({
    mock: { execute: async () => { throw new Error("provider unavailable"); } }
  });
  const result = await runAgentExecution({
    request, config, registry: failingRegistry, workspaceAdapter, validationAdapter,
    runtimeEnabled: true, clock
  });
  assert.equal(result.status, "failed");
  assert.equal(result.error, "runtime_execution_error");
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
});

test("runtime observes an already-aborted signal before creating a workspace", async () => {
  const controller = new AbortController();
  controller.abort();
  const result = await runAgentExecution({
    request, config, registry, workspaceAdapter, validationAdapter,
    runtimeEnabled: true, signal: controller.signal
  });
  assert.equal(result.status, "cancelled");
  assert.deepEqual(workspaceAdapter.activeWorkspaces(), []);
});


test("workspace manager can be injected into the runtime lifecycle", async () => {
  const backend = createMockWorkspaceBackend();
  const managedWorkspace = createWorkspaceManager({
    backend,
    policy: {
      read_paths: ["src", "tests"],
      write_paths: ["src"],
      allowed_commands: ["node", "npm"],
      network: "disabled",
      secrets: "none",
      host_mounts: false
    }
  });
  const managedRegistry = createProviderRegistry({
    mock: { execute: async ({ context }) => {
      assert.equal(context.workspace.mode, "managed");
      return { status: "succeeded", changed_files: ["src/example.js"] };
    } }
  });
  const result = await runAgentExecution({
    request, config, registry: managedRegistry, workspaceAdapter: managedWorkspace, validationAdapter,
    runtimeEnabled: true, clock
  });
  assert.equal(result.status, "succeeded");
  assert.equal(managedWorkspace.activeCount, 0);
  assert.equal(backend.activeHandles(), 0);
});
