import test from "node:test";
import assert from "node:assert/strict";
import { createForgeHost } from "../adapters/host/bootstrap.mjs";

const hostToken = "bootstrap-local-token-with-at-least-32-chars";
const config = { execution: { mode: "github_actions", runtime_enabled: false, adapters: { github_actions: { enabled: true } } } };
function dependencies(overrides = {}) {
  return {
    loadConfig: async () => config, tokenProvider: async () => "github-api-token",
    hostToken, repository: "Enzohenr/Forge", workflowId: "execution-preflight.yml",
    fetch: async () => { throw new Error("unexpected_network_call"); },
    store: { get: async () => null, set: async () => {}, createIfAbsent: async () => ({ created: true }) },
    ...overrides
  };
}

test("bootstrap validates explicit infrastructure dependencies", async () => {
  await assert.rejects(createForgeHost({}), /forge_bootstrap_config_loader_required/);
  await assert.rejects(createForgeHost(dependencies({ tokenProvider: undefined })), /forge_bootstrap_github_token_provider_required/);
  await assert.rejects(createForgeHost(dependencies({ hostToken: "short" })), /forge_bootstrap_host_token_must_be_at_least_32_characters/);
  await assert.rejects(createForgeHost(dependencies({ repository: "invalid" })), /forge_bootstrap_repository_invalid/);
});

test("bootstrap rejects configurations without enabled GitHub Actions adapter", async () => {
  await assert.rejects(createForgeHost(dependencies({ loadConfig: async () => ({ execution: { mode: "native_backend" } }) })),
    /forge_bootstrap_github_actions_adapter_not_enabled/);
});

test("bootstrap starts a loopback host and keeps runtime disabled", async () => {
  const app = await createForgeHost(dependencies());
  const address = await app.start();
  try {
    assert.equal(address.host, "127.0.0.1");
    const health = await fetch(`http://${address.host}:${address.port}/health`);
    assert.equal(health.status, 200);
    const response = await fetch(`http://${address.host}:${address.port}/v1/executions`, {
      method: "POST",
      headers: { authorization: `Bearer ${hostToken}`, "content-type": "application/json" },
      body: JSON.stringify({ request: {
        execution_id: "bootstrap-e1", task_id: "bootstrap-t1",
        authorization: { approved: true, actor: "human", timestamp: new Date().toISOString() }
      } })
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).reason, "execution_runtime_disabled");
  } finally { await app.stop(); }
});

test("bootstrap prevents duplicate start and supports restart after stop", async () => {
  const app = await createForgeHost(dependencies());
  await app.start();
  await assert.rejects(app.start(), /forge_bootstrap_already_started/);
  await app.stop();
  assert.equal((await app.start()).host, "127.0.0.1");
  await app.stop();
});
