import test from "node:test";
import assert from "node:assert/strict";
import { createExecutionAdapterRegistry, resolveExecutionAdapter } from "../adapters/execution/contract.mjs";

const adapter = {
  start: async () => ({ id: "job-1" }),
  getStatus: async () => ({ status: "queued" }),
  cancel: async () => ({ cancelled: true }),
  collectResult: async () => ({ status: "succeeded" })
};
const config = { execution: { mode: "github_actions", runtime_enabled: true, adapters: { github_actions: { enabled: true }, native_backend: { enabled: false } } } };

test("registry accepts adapters implementing the asynchronous lifecycle", () => {
  const registry = createExecutionAdapterRegistry({ github_actions: adapter });
  assert.deepEqual(registry.ids(), ["github_actions"]);
  assert.equal(registry.get("github_actions"), adapter);
});

test("registry rejects incomplete adapters", () => {
  assert.throws(() => createExecutionAdapterRegistry({ broken: { start: async () => ({}) } }), { message: "execution_adapter_contract_invalid" });
});

test("execution mode requires host and project opt-in", () => {
  const registry = createExecutionAdapterRegistry({ github_actions: adapter });
  assert.equal(resolveExecutionAdapter({ config, registry }).reason, "execution_runtime_disabled");
  assert.equal(resolveExecutionAdapter({ config: { execution: { ...config.execution, runtime_enabled: false } }, registry, runtimeEnabled: true }).reason, "execution_runtime_disabled");
  const result = resolveExecutionAdapter({ config, registry, runtimeEnabled: true });
  assert.equal(result.status, "ready");
  assert.equal(result.mode, "github_actions");
  assert.equal(result.adapter, adapter);
});

test("disabled or unavailable modes fail closed", () => {
  const registry = createExecutionAdapterRegistry({ github_actions: adapter });
  const disabled = resolveExecutionAdapter({ config: { execution: { ...config.execution, adapters: { github_actions: { enabled: false } } } }, registry, runtimeEnabled: true });
  assert.equal(disabled.reason, "execution_adapter_disabled");
  const missing = resolveExecutionAdapter({ config: { execution: { ...config.execution, mode: "native_backend" } }, registry, runtimeEnabled: true });
  assert.equal(missing.reason, "execution_adapter_disabled");
});
