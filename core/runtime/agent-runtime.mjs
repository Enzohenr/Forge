function blocked(request, reason) {
  return {
    execution_id: request?.execution_id ?? "unknown",
    task_id: request?.task_id ?? "unknown",
    status: "blocked",
    provider: request?.provider ?? "unknown",
    model: request?.model ?? "unknown",
    changed_files: [],
    tests: [],
    artifacts: [],
    limitations: [],
    error: reason
  };
}

function validRequest(request) {
  return Boolean(
    request &&
    typeof request.execution_id === "string" && request.execution_id.trim() &&
    typeof request.task_id === "string" && request.task_id.trim() &&
    typeof request.provider === "string" && request.provider.trim() &&
    typeof request.model === "string" && request.model.trim() &&
    request.authorization?.approved === true &&
    typeof request.authorization.actor === "string" && request.authorization.actor.trim() &&
    Number.isFinite(Date.parse(request.authorization.timestamp)) &&
    Number.isInteger(request.budget?.max_steps) && request.budget.max_steps > 0 &&
    Number.isInteger(request.budget?.timeout_minutes) && request.budget.timeout_minutes > 0
  );
}

function normalizeTests(tests) {
  if (!Array.isArray(tests)) return [];
  return tests.filter((item) =>
    item && typeof item.name === "string" &&
    ["passed", "failed", "skipped", "not_run"].includes(item.status)
  ).map(({ name, command, status, evidence }) => ({
    name,
    ...(typeof command === "string" ? { command } : {}),
    status,
    ...(typeof evidence === "string" ? { evidence } : {})
  }));
}

/**
 * Provider-neutral orchestration. All workspace and validation capabilities are
 * injected by the host; this module never accesses the filesystem, shell or network.
 * Workspace adapters are responsible for providing actual isolation.
 */
export async function runAgentExecution({
  request,
  config,
  registry,
  workspaceAdapter,
  validationAdapter,
  credential,
  runtimeEnabled = false,
  validateRequest = () => true,
  signal,
  clock = () => Date.now()
}) {
  if (runtimeEnabled !== true) return blocked(request, "runtime_execution_disabled");
  if (request?.authorization?.approved !== true) return blocked(request, "human_authorization_missing");
  if (!validRequest(request) || !validateRequest(request)) return blocked(request, "execution_request_invalid");

  const providerConfig = config?.providers?.[request.provider];
  if (!providerConfig || providerConfig.enabled !== true) return blocked(request, "provider_disabled");
  if (!providerConfig.models?.includes(request.model)) return blocked(request, "model_not_allowed");
  if (typeof providerConfig.credential_env === "string" && !credential) return blocked(request, "provider_credential_missing");
  if (!registry?.get(request.provider)) return blocked(request, "provider_adapter_unavailable");
  if (typeof workspaceAdapter?.create !== "function" || typeof workspaceAdapter?.dispose !== "function") {
    return blocked(request, "workspace_adapter_unavailable");
  }
  if (typeof validationAdapter?.run !== "function") return blocked(request, "validation_adapter_unavailable");
  if (signal?.aborted) return { ...blocked(request, "execution_cancelled"), status: "cancelled" };

  const startedAt = clock();
  let workspace;
  let result;
  let cleanupError;

  try {
    workspace = await workspaceAdapter.create({ request, signal });
    if (!workspace || typeof workspace !== "object") {
      return blocked(request, "workspace_creation_failed");
    }
    if (signal?.aborted) {
      result = { ...blocked(request, "execution_cancelled"), status: "cancelled" };
    } else {
      const { executeWithProvider } = await import("../../adapters/providers/contract.mjs");
      const providerResult = await executeWithProvider({
        request,
        config,
        registry,
        credential,
        runtimeEnabled,
        validateRequest,
        context: { workspace, signal }
      });

      if (providerResult.status !== "succeeded") {
        result = {
          ...blocked(request, providerResult.reason ?? providerResult.error ?? providerResult.status),
          status: providerResult.status,
          ...(providerResult.status === "failed" ? { error: providerResult.reason ?? providerResult.error ?? "provider_execution_failed" } : {})
        };
      } else if (signal?.aborted) {
        result = { ...blocked(request, "execution_cancelled"), status: "cancelled" };
      } else {
        const validation = await validationAdapter.run({ request, workspace, providerResult, signal });
        const tests = normalizeTests(validation?.tests);
        const validationPassed = validation?.status === "passed" && tests.every((item) => item.status === "passed" || item.status === "skipped");
        result = {
          execution_id: request.execution_id,
          task_id: request.task_id,
          status: validationPassed ? "succeeded" : "incomplete",
          provider: request.provider,
          model: request.model,
          changed_files: Array.isArray(providerResult.changed_files) ? providerResult.changed_files.filter((item) => typeof item === "string") : [],
          tests,
          artifacts: Array.isArray(providerResult.artifacts) ? providerResult.artifacts.filter((item) => typeof item === "string") : [],
          limitations: [
            ...(Array.isArray(providerResult.limitations) ? providerResult.limitations.filter((item) => typeof item === "string") : []),
            ...(validationPassed ? [] : ["validation_not_passed"])
          ]
        };
      }
    }
  } catch (error) {
    result = {
      ...blocked(request, "runtime_execution_error"),
      status: "failed",
      error: "runtime_execution_error"
    };
  } finally {
    if (workspace) {
      try {
        await workspaceAdapter.dispose({ request, workspace });
      } catch {
        cleanupError = true;
      }
    }
  }

  if (!result) result = blocked(request, "runtime_result_missing");
  if (cleanupError) {
    result.status = result.status === "succeeded" ? "incomplete" : result.status;
    result.limitations = [...(result.limitations ?? []), "workspace_cleanup_failed"];
  }
  return {
    ...result,
    started_at: new Date(startedAt).toISOString(),
    finished_at: new Date(clock()).toISOString()
  };
}

/** A deterministic test adapter. It performs no provider calls or filesystem work. */
export function createMockWorkspaceAdapter() {
  const active = new Set();
  return Object.freeze({
    async create({ request }) {
      const workspace = Object.freeze({ id: `mock-${request.execution_id}`, mode: "simulation" });
      active.add(workspace.id);
      return workspace;
    },
    async dispose({ workspace }) {
      active.delete(workspace.id);
    },
    activeWorkspaces() { return [...active]; }
  });
}

/** A deterministic validator for simulation and contract tests. */
export function createMockValidationAdapter({ status = "passed" } = {}) {
  return Object.freeze({
    async run() {
      return {
        status,
        tests: [{ name: "runtime-contract", status: status === "passed" ? "passed" : "not_run" }]
      };
    }
  });
}
