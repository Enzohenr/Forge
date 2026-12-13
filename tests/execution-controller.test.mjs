import test from "node:test";
import assert from "node:assert/strict";
import { createExecutionAdapterRegistry } from "../adapters/execution/contract.mjs";
import { createExecutionController } from "../core/runtime/execution-controller.mjs";

function setup({ runtimeEnabled = false, projectEnabled = false, adapterEnabled = true } = {}) {
  const calls = [];
  const adapter = {
    async start(request) { calls.push(["start", request]); return { status: "accepted" }; },
    async getStatus(input) { calls.push(["status", input]); return { status: "queued" }; },
    async cancel(input) { calls.push(["cancel", input]); return { status: "cancellation_requested" }; },
    async collectResult(input) { calls.push(["collect", input]); return { status: "available" }; },
    async waitForResult(input) { calls.push(["wait", input]); return { status: "available" }; }
  };
  const config = {
    execution: {
      mode: "github_actions",
      runtime_enabled: projectEnabled,
      adapters: { github_actions: { enabled: adapterEnabled } }
    }
  };
  const registry = createExecutionAdapterRegistry({ github_actions: adapter });
  return { controller: createExecutionController({ config, registry, runtimeEnabled }), calls };
}

const request = {
  execution_id: "execution-001",
  task_id: "task-001",
  authorization: {
    approved: true, actor: "maintainer",
    timestamp: "2026-12-12T12:00:00.000Z"
  }
};

test("controller requires both independent runtime opt-ins before start", async () => {
  const hostOff = setup({ projectEnabled: true, runtimeEnabled: false });
  assert.equal((await hostOff.controller.start({ request })).reason, "execution_runtime_disabled");
  assert.equal(hostOff.calls.length, 0);

  const projectOff = setup({ projectEnabled: false, runtimeEnabled: true });
  assert.equal((await projectOff.controller.start({ request })).reason, "execution_runtime_disabled");
  assert.equal(projectOff.calls.length, 0);
});

test("controller dispatches only a valid authorized request when both gates are enabled", async () => {
  const { controller, calls } = setup({ projectEnabled: true, runtimeEnabled: true });
  assert.deepEqual(await controller.start({ request }), { status: "accepted" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "start");
  assert.equal((await controller.start({ request: { ...request, authorization: null } })).reason,
    "execution_request_invalid");
  assert.equal(calls.length, 1);
});

test("status, cancellation and result inspection remain available while starts are disabled", async () => {
  const { controller, calls } = setup();
  assert.equal((await controller.getStatus({ execution_id: request.execution_id })).status, "queued");
  assert.equal((await controller.cancel({ execution_id: request.execution_id })).status, "cancellation_requested");
  assert.equal((await controller.collectResult({ execution_id: request.execution_id })).status, "available");
  assert.deepEqual(calls.map(([name]) => name), ["status", "cancel", "collect"]);
});

test("controller rejects malformed IDs and disabled adapters", async () => {
  const { controller } = setup();
  assert.equal((await controller.getStatus({ execution_id: "../bad" })).reason, "execution_id_invalid");
  const disabled = setup({ adapterEnabled: false });
  assert.equal((await disabled.controller.getStatus({ execution_id: request.execution_id })).reason,
    "execution_adapter_disabled");
});

test("controller delegates bounded result waiting to capable adapters", async () => {
  const { controller, calls } = setup();
  const result = await controller.waitForResult({
    execution_id: request.execution_id, pollIntervalMs: 500, timeoutMs: 5000
  });
  assert.equal(result.status, "available");
  assert.equal(calls[0][0], "wait");
  assert.equal(calls[0][1].timeoutMs, 5000);
});

test("controller rejects unsafe polling limits", async () => {
  const { controller, calls } = setup();
  assert.equal((await controller.waitForResult({
    execution_id: request.execution_id, pollIntervalMs: 1
  })).reason, "execution_polling_arguments_invalid");
  assert.equal(calls.length, 0);
});
