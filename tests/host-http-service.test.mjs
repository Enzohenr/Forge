import test from "node:test";
import assert from "node:assert/strict";
import { createForgeHostService } from "../adapters/host/http-service.mjs";

const token = "local-development-token-with-32-chars-minimum";

function fakeController() {
  const calls = [];
  return {
    calls,
    async start(input) { calls.push(["start", input]); return { status: "blocked", reason: "execution_runtime_disabled" }; },
    async getStatus(input) { calls.push(["status", input]); return { status: "queued", ...input }; },
    async cancel(input) { calls.push(["cancel", input]); return { status: "cancellation_requested", ...input }; },
    async collectResult(input) { calls.push(["result", input]); return { status: "available", ...input }; }
  };
}

async function withHost(controller, run, options = {}) {
  const host = createForgeHostService({ controller, token, ...options });
  const address = await host.start();
  try {
    await run(`http://${address.host}:${address.port}`);
  } finally {
    await host.stop();
  }
}

test("host binds only to loopback and requires a strong token", () => {
  const controller = fakeController();
  assert.throws(() => createForgeHostService({ controller, token: "short" }),
    /forge_host_token_must_be_at_least_32_characters/);
  assert.throws(() => createForgeHostService({ controller, token, host: "0.0.0.0" }),
    /forge_host_must_bind_to_loopback/);
});

test("health is public but execution API requires bearer authentication", async () => {
  const controller = fakeController();
  await withHost(controller, async (base) => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok", service: "forge-host" });

    const denied = await fetch(`${base}/v1/executions/task-1/status`);
    assert.equal(denied.status, 401);
    assert.deepEqual(controller.calls, []);
  });
});

test("host routes authenticated status, cancel and result operations", async () => {
  const controller = fakeController();
  await withHost(controller, async (base) => {
    const headers = { authorization: `Bearer ${token}` };
    for (const [path, method, expected] of [
      ["/v1/executions/task-2/status", "GET", "queued"],
      ["/v1/executions/task-2/cancel", "POST", "cancellation_requested"],
      ["/v1/executions/task-2/result", "POST", "available"]
    ]) {
      const response = await fetch(base + path, { method, headers });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).status, expected);
    }
    assert.deepEqual(controller.calls.map(([name]) => name), ["status", "cancel", "result"]);
  });
});

test("host forwards start requests but preserves controller runtime gates", async () => {
  const controller = fakeController();
  await withHost(controller, async (base) => {
    const response = await fetch(base + "/v1/executions", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ request: { execution_id: "e-1", task_id: "t-1" } })
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { status: "blocked", reason: "execution_runtime_disabled" });
    assert.equal(controller.calls[0][0], "start");
  });
});

test("host rejects oversized bodies and unknown routes", async () => {
  const controller = fakeController();
  await withHost(controller, async (base) => {
    const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    const oversized = await fetch(base + "/v1/executions", {
      method: "POST", headers, body: JSON.stringify({ data: "x".repeat(200) })
    });
    assert.equal(oversized.status, 413);
    const missing = await fetch(base + "/v1/unknown", { headers });
    assert.equal(missing.status, 404);
  }, { maxBodyBytes: 128 });
});

test("host rejects invalid JSON and unsupported content types", async () => {
  const controller = fakeController();
  await withHost(controller, async (base) => {
    const headers = { authorization: `Bearer ${token}`, "content-type": "text/plain" };
    const response = await fetch(base + "/v1/executions", { method: "POST", headers, body: "nope" });
    assert.equal(response.status, 415);
  });
});
