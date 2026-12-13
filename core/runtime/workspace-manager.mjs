const SAFE_RELATIVE_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.?($|\/))(?!.*\\\\)[A-Za-z0-9._/-]+$/;
const ISOLATION_LEVELS = new Set(["container", "microvm", "vm"]);

function normalizePaths(paths, field) {
  if (!Array.isArray(paths)) throw new TypeError(`${field} must be an array`);
  const normalized = [...new Set(paths.map((path) => {
    if (typeof path !== "string" || !path.trim() || !SAFE_RELATIVE_PATH.test(path)) {
      throw new TypeError(`${field} contains an unsafe relative path`);
    }
    return path.replace(/\/+$/, "");
  }))];
  return normalized;
}

function isWithinAllowedPath(candidate, allowed) {
  return allowed.some((root) => candidate === root || candidate.startsWith(`${root}/`));
}

function validatePolicy(policy, request) {
  if (!policy || typeof policy !== "object") throw new TypeError("workspace_policy_required");
  const readPaths = normalizePaths(policy.read_paths ?? [], "read_paths");
  const writePaths = normalizePaths(policy.write_paths ?? [], "write_paths");
  const commands = [...new Set(policy.allowed_commands ?? [])];
  if (commands.some((command) => typeof command !== "string" || !/^[A-Za-z0-9._+-]+$/.test(command))) {
    throw new TypeError("allowed_commands_invalid");
  }
  if (policy.network !== "disabled" || policy.secrets !== "none" || policy.host_mounts !== false) {
    throw new TypeError("workspace_policy_must_deny_network_secrets_and_host_mounts");
  }
  if (request && Object.hasOwn(request, "allowed_paths") && !Array.isArray(request.allowed_paths)) {
    throw new TypeError("request.allowed_paths_must_be_an_array");
  }
  if (Array.isArray(request?.allowed_paths)) {
    const requested = normalizePaths(request.allowed_paths, "request.allowed_paths");
    if (writePaths.some((path) => !isWithinAllowedPath(path, requested))) {
      throw new TypeError("write_paths_exceed_request_scope");
    }
  }
  return Object.freeze({
    read_paths: Object.freeze(readPaths),
    write_paths: Object.freeze(writePaths),
    allowed_commands: Object.freeze(commands),
    network: "disabled",
    secrets: "none",
    host_mounts: false
  });
}

function validAttestation(attestation) {
  return Boolean(
    attestation &&
    ISOLATION_LEVELS.has(attestation.isolation_level) &&
    attestation.network_disabled === true &&
    attestation.host_mounts_disabled === true &&
    attestation.docker_socket_unavailable === true &&
    attestation.secrets_injected === false &&
    attestation.resource_limits_enforced === true &&
    attestation.filesystem_policy_enforced === true &&
    attestation.command_allowlist_enforced === true &&
    attestation.lifetime_limit_enforced === true &&
    attestation.workspace_is_ephemeral === true &&
    attestation.step_limit_enforced === true
  );
}

/**
 * Workspace lifecycle and policy manager.
 *
 * The backend is a trusted host boundary: it must enforce the requested controls
 * and return an attestation. This module validates that declaration; it cannot
 * independently prove kernel/container isolation.
 */
export function createWorkspaceManager({
  backend,
  policy,
  maxActiveWorkspaces = 2,
  maxLifetimeMinutes = 60,
  clock = () => Date.now()
} = {}) {
  if (typeof backend?.provision !== "function" || typeof backend?.destroy !== "function") {
    throw new TypeError("workspace_backend_must_implement_provision_and_destroy");
  }
  if (!Number.isInteger(maxActiveWorkspaces) || maxActiveWorkspaces < 1) {
    throw new TypeError("maxActiveWorkspaces_must_be_positive_integer");
  }
  if (!Number.isInteger(maxLifetimeMinutes) || maxLifetimeMinutes < 1) {
    throw new TypeError("maxLifetimeMinutes_must_be_positive_integer");
  }

  const active = new Map();

  return Object.freeze({
    async create({ request, signal } = {}) {
      if (signal?.aborted) throw new Error("workspace_creation_cancelled");
      if (active.size >= maxActiveWorkspaces) throw new Error("workspace_capacity_exceeded");
      const effectivePolicy = validatePolicy(policy, request);
      const requestedMinutes = request?.budget?.timeout_minutes;
      const lifetimeMinutes = Math.min(
        Number.isInteger(requestedMinutes) && requestedMinutes > 0 ? requestedMinutes : maxLifetimeMinutes,
        maxLifetimeMinutes
      );
      const createdAt = clock();
      const provisioned = await backend.provision({
        execution_id: request?.execution_id,
        policy: effectivePolicy,
        limits: Object.freeze({
          lifetime_minutes: lifetimeMinutes,
          max_steps: request?.budget?.max_steps,
          network: "disabled",
          secrets: "none"
        }),
        signal
      });

      if (!provisioned || typeof provisioned.handle !== "object" || !provisioned.handle ||
          typeof provisioned.workspace_id !== "string" || !provisioned.workspace_id.trim() ||
          !validAttestation(provisioned.attestation)) {
        if (provisioned?.handle) {
          try { await backend.destroy({ handle: provisioned.handle }); } catch { /* backend cleanup is best effort */ }
        }
        throw new Error("workspace_backend_attestation_invalid");
      }
      if (active.has(provisioned.workspace_id)) {
        try { await backend.destroy({ handle: provisioned.handle }); } catch { /* backend cleanup is best effort */ }
        throw new Error("workspace_id_collision");
      }

      const descriptor = Object.freeze({
        id: provisioned.workspace_id,
        mode: "managed",
        isolation_level: provisioned.attestation.isolation_level,
        policy: effectivePolicy,
        created_at: new Date(createdAt).toISOString(),
        expires_at: new Date(createdAt + lifetimeMinutes * 60_000).toISOString()
      });
      active.set(descriptor.id, { handle: provisioned.handle, descriptor });
      return descriptor;
    },

    async dispose({ workspace } = {}) {
      const entry = active.get(workspace?.id);
      if (!entry) return { disposed: false, reason: "workspace_not_active" };
      await backend.destroy({ handle: entry.handle });
      active.delete(workspace.id);
      return { disposed: true, workspace_id: workspace.id };
    },

    listActive() {
      return [...active.values()].map(({ descriptor }) => descriptor);
    },

    get activeCount() {
      return active.size;
    }
  });
}

/** Backend for tests only. It does not create containers or isolate processes. */
export function createMockWorkspaceBackend({
  attestation = {
    isolation_level: "container",
    network_disabled: true,
    host_mounts_disabled: true,
    docker_socket_unavailable: true,
    secrets_injected: false,
    resource_limits_enforced: true,
    filesystem_policy_enforced: true,
    command_allowlist_enforced: true,
    lifetime_limit_enforced: true,
    workspace_is_ephemeral: true,
    step_limit_enforced: true
  }
} = {}) {
  const handles = new Set();
  let sequence = 0;
  return Object.freeze({
    async provision() {
      const handle = Object.freeze({ mock_handle: ++sequence });
      handles.add(handle);
      return { handle, workspace_id: `mock-workspace-${sequence}`, attestation };
    },
    async destroy({ handle }) {
      handles.delete(handle);
    },
    activeHandles() { return handles.size; }
  });
}
