import test from "node:test";
import assert from "node:assert/strict";
import { createProviderRegistry, executeWithProvider } from "../adapters/providers/contract.mjs";

const request = {
  execution_id: "exec-1",
  task_id: "42",
  provider: "sample",
  model: "model-a",
  budget: { max_steps: 5, timeout_minutes: 5 },
  authorization: { approved: true, actor: "owner", timestamp: "2026-12-12T10:00:00Z" }
};
const config = { providers: { sample: { enabled: true, models: ["model-a"], credential_env: "SAMPLE_KEY" } } };

test("execution is blocked unless runtime explicitly opts in", async () => {
  const registry = createProviderRegistry({ sample: { execute: async () => { throw new Error("must not run"); } } });
  assert.deepEqual(await executeWithProvider({ request, config, registry, credential: "secret" }), { status: "blocked", reason: "runtime_execution_disabled" });
});

test("provider receives credential only after all execution gates pass", async () => {
  let received;
  const registry = createProviderRegistry({ sample: { execute: async (input) => {
    received = input;
    return { status: "succeeded", changed_files: ["src/a.js"], tests: [{ name: "unit", status: "passed" }], secret: "must-not-leak" };
  } } });
  const result = await executeWithProvider({ request, config, registry, credential: "secret", runtimeEnabled: true });
  assert.equal(received.credential, "secret");
  assert.equal(result.status, "succeeded");
  assert.equal("secret" in result, false);
  assert.equal("secret" in result, false);
});

test("malformed execution envelopes cannot be dispatched", async () => {
  const registry = createProviderRegistry({ sample: { execute: async () => ({ status: "succeeded" }) } });
  const malformed = { ...request, budget: undefined };
  assert.equal((await executeWithProvider({ request: malformed, config, registry, credential: "secret", runtimeEnabled: true })).reason, "execution_request_invalid");
});

test("disabled providers, unauthorized requests and missing credentials fail closed", async () => {
  const registry = createProviderRegistry({ sample: { execute: async () => ({ status: "succeeded" }) } });
  assert.equal((await executeWithProvider({ request: { ...request, authorization: { approved: false } }, config, registry, credential: "x", runtimeEnabled: true })).reason, "human_authorization_missing");
  assert.equal((await executeWithProvider({ request, config: { providers: { sample: { ...config.providers.sample, enabled: false } } }, registry, credential: "x", runtimeEnabled: true })).reason, "provider_disabled");
  assert.equal((await executeWithProvider({ request, config, registry, runtimeEnabled: true })).reason, "provider_credential_missing");
});
