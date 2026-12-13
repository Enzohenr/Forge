import { setTimeout as delay } from "node:timers/promises";
import { resolveExecutionAdapter } from "../../adapters/execution/contract.mjs";

const MODES = new Set(["github_actions", "native_backend"]);
const SAFE_ID = /^[A-Za-z0-9._-]{1,100}$/;

function validRequest(request) {
  return Boolean(
    request && SAFE_ID.test(request.execution_id ?? "") &&
    SAFE_ID.test(request.task_id ?? "") &&
    request.authorization?.approved === true &&
    typeof request.authorization.actor === "string" &&
    request.authorization.actor.trim() &&
    Number.isFinite(Date.parse(request.authorization.timestamp))
  );
}

function resolveConfiguredAdapter(config, registry) {
  const mode = config?.execution?.mode;
  if (!MODES.has(mode)) return { status: "blocked", reason: "execution_mode_invalid" };
  if (config.execution.adapters?.[mode]?.enabled !== true) {
    return { status: "blocked", reason: "execution_adapter_disabled", mode };
  }
  const adapter = registry?.get(mode);
  if (!adapter) return { status: "blocked", reason: "execution_adapter_unavailable", mode };
  return { status: "ready", mode, adapter };
}

/**
 * Coordinates execution lifecycle calls without implementing providers,
 * workspaces, credentials, repository writes, or agent execution itself.
 */
export function createExecutionController({
  config, registry, runtimeEnabled = false
} = {}) {
  if (!config?.execution || typeof registry?.get !== "function") {
    throw new TypeError("execution_controller_dependencies_invalid");
  }

  function forReadOperation() {
    return resolveConfiguredAdapter(config, registry);
  }

  return Object.freeze({
    async start({ request } = {}) {
      const resolved = resolveExecutionAdapter({ config, registry, runtimeEnabled });
      if (resolved.status !== "ready") return resolved;
      if (!validRequest(request)) {
        return { status: "blocked", reason: "execution_request_invalid" };
      }
      return resolved.adapter.start(request);
    },

    async getStatus({ execution_id: executionId } = {}) {
      if (!SAFE_ID.test(executionId ?? "")) {
        return { status: "blocked", reason: "execution_id_invalid" };
      }
      const resolved = forReadOperation();
      if (resolved.status !== "ready") return resolved;
      return resolved.adapter.getStatus({ execution_id: executionId });
    },

    async cancel({ execution_id: executionId } = {}) {
      if (!SAFE_ID.test(executionId ?? "")) {
        return { status: "blocked", reason: "execution_id_invalid" };
      }
      const resolved = forReadOperation();
      if (resolved.status !== "ready") return resolved;
      return resolved.adapter.cancel({ execution_id: executionId });
    },

    async collectResult({ execution_id: executionId } = {}) {
      if (!SAFE_ID.test(executionId ?? "")) {
        return { status: "blocked", reason: "execution_id_invalid" };
      }
      const resolved = forReadOperation();
      if (resolved.status !== "ready") return resolved;
      return resolved.adapter.collectResult({ execution_id: executionId });
    },

    async waitForResult({
      execution_id: executionId, pollIntervalMs = 3000,
      timeoutMs = 600000, signal
    } = {}) {
      if (!SAFE_ID.test(executionId ?? "") ||
          !Number.isInteger(pollIntervalMs) || pollIntervalMs < 250 || pollIntervalMs > 60000 ||
          !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 3600000) {
        return { status: "blocked", reason: "execution_polling_arguments_invalid" };
      }
      const resolved = forReadOperation();
      if (resolved.status !== "ready") return resolved;
      if (typeof resolved.adapter.waitForResult === "function") {
        return resolved.adapter.waitForResult({ execution_id: executionId, pollIntervalMs, timeoutMs, signal });
      }

      const deadline = Date.now() + timeoutMs;
      while (true) {
        if (signal?.aborted) return { status: "cancelled", execution_id: executionId, reason: "polling_aborted" };
        const current = await resolved.adapter.getStatus({ execution_id: executionId });
        if (current.status === "succeeded") return resolved.adapter.collectResult({ execution_id: executionId });
        if (["failed", "cancelled", "timed_out", "blocked", "incomplete", "unknown", "not_found"].includes(current.status)) {
          return { status: "unavailable", execution_id: executionId, workflow_status: current.status, reason: current.reason ?? "workflow_not_successful" };
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) return { status: "timeout", execution_id: executionId, workflow_status: current.status };
        try {
          await delay(Math.min(pollIntervalMs, remaining), undefined, { signal });
        } catch (error) {
          if (error?.name === "AbortError") {
            return { status: "cancelled", execution_id: executionId, reason: "polling_aborted" };
          }
          throw error;
        }
      }
    }
  });
}
