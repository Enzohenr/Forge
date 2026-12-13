import test from "node:test";
import assert from "node:assert/strict";
import {
  createMockWorkspaceBackend,
  createWorkspaceManager
} from "../core/runtime/workspace-manager.mjs";

const policy = {
  read_paths: ["src", "tests"],
  write_paths: ["src"],
  allowed_commands: ["node", "npm"],
  network: "disabled",
  secrets: "none",
  host_mounts: false
};
const request = {
  execution_id: "exec-1",
  allowed_paths: ["src"],
  budget: { max_steps: 8, timeout_minutes: 20 }
};

test("manager provisions a constrained workspace and disposes it", async () => {
  const backend = createMockWorkspaceBackend();
  const manager = createWorkspaceManager({ backend, policy });
  const workspace = await manager.create({ request });
  assert.equal(workspace.mode, "managed");
  assert.equal(workspace.isolation_level, "container");
  assert.deepEqual(workspace.policy.write_paths, ["src"]);
  assert.equal(manager.activeCount, 1);
  const result = await manager.dispose({ workspace });
  assert.equal(result.disposed, true);
  assert.equal(manager.activeCount, 0);
  assert.equal(backend.activeHandles(), 0);
});

test("manager refuses backends that cannot attest required isolation controls", async () => {
  const backend = createMockWorkspaceBackend({
    attestation: { isolation_level: "container", network_disabled: false }
  });
  const manager = createWorkspaceManager({ backend, policy });
  await assert.rejects(
    manager.create({ request }),
    { message: "workspace_backend_attestation_invalid" }
  );
  assert.equal(backend.activeHandles(), 0);
});

test("manager rejects unsafe paths and writes outside the issue scope", async () => {
  const manager = createWorkspaceManager({ backend: createMockWorkspaceBackend(), policy });
  await assert.rejects(
    manager.create({ request: { ...request, allowed_paths: ["docs"], budget: request.budget } }),
    { message: "write_paths_exceed_request_scope" }
  );
  const unsafe = createWorkspaceManager({
    backend: createMockWorkspaceBackend(),
    policy: { ...policy, write_paths: ["../outside"] }
  });
  await assert.rejects(unsafe.create({ request }), /unsafe relative path/);
});

test("manager always denies network, host mounts and secrets", async () => {
  for (const invalid of [
    { ...policy, network: "enabled" },
    { ...policy, secrets: "inherit" },
    { ...policy, host_mounts: true }
  ]) {
    const manager = createWorkspaceManager({ backend: createMockWorkspaceBackend(), policy: invalid });
    await assert.rejects(manager.create({ request }), /workspace_policy_must_deny/);
  }
});

test("manager enforces active capacity and caps workspace lifetime", async () => {
  const backend = createMockWorkspaceBackend();
  const manager = createWorkspaceManager({
    backend, policy, maxActiveWorkspaces: 1, maxLifetimeMinutes: 10,
    clock: () => Date.parse("2026-12-12T10:00:00Z")
  });
  const workspace = await manager.create({ request });
  assert.equal(workspace.expires_at, "2026-12-12T10:10:00.000Z");
  await assert.rejects(manager.create({ request }), { message: "workspace_capacity_exceeded" });
  await manager.dispose({ workspace });
});

test("manager rejects creation when cancellation was already requested", async () => {
  const controller = new AbortController();
  controller.abort();
  const manager = createWorkspaceManager({ backend: createMockWorkspaceBackend(), policy });
  await assert.rejects(
    manager.create({ request, signal: controller.signal }),
    { message: "workspace_creation_cancelled" }
  );
});
