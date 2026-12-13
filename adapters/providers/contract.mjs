const ALLOWED_STATUSES = new Set(["succeeded", "failed", "cancelled", "blocked", "incomplete"]);

export function createProviderRegistry(entries = {}) {
  const registry = new Map(Object.entries(entries));
  for (const [id, adapter] of registry) {
    if (!id || typeof adapter?.execute !== "function") {
      throw new TypeError(`Provider adapter ${id || "<empty>"} must implement execute()`);
    }
  }
  return Object.freeze({
    get(id) { return registry.get(id) ?? null; },
    ids() { return [...registry.keys()]; }
  });
}

function hasValidExecutionEnvelope(request) {
  return Boolean(
    request &&
    typeof request.execution_id === "string" && request.execution_id.trim() &&
    typeof request.task_id === "string" && request.task_id.trim() &&
    typeof request.provider === "string" && request.provider.trim() &&
    typeof request.model === "string" && request.model.trim() &&
    request.authorization?.approved === true &&
    typeof request.authorization.actor === "string" && request.authorization.actor.trim() &&
    typeof request.authorization.timestamp === "string" &&
    Number.isInteger(request.budget?.max_steps) && request.budget.max_steps > 0 &&
    Number.isInteger(request.budget?.timeout_minutes) && request.budget.timeout_minutes > 0
  );
}

/**
 * Invoke a provider only after both project configuration and the host runtime
 * explicitly enable execution. Credentials and optional execution context are
 * passed only after all gates pass. This module never reads process.env.
 */
export async function executeWithProvider({
  request,
  config,
  registry,
  credential,
  runtimeEnabled = false,
  validateRequest = () => true,
  context = {}
}) {
  if (runtimeEnabled !== true) return { status: "blocked", reason: "runtime_execution_disabled" };
  if (request?.authorization?.approved !== true) return { status: "blocked", reason: "human_authorization_missing" };
  if (!hasValidExecutionEnvelope(request) || !validateRequest(request)) return { status: "blocked", reason: "execution_request_invalid" };

  const providerId = request.provider;
  const providerConfig = config?.providers?.[providerId];
  if (!providerConfig || providerConfig.enabled !== true) return { status: "blocked", reason: "provider_disabled" };
  if (!providerConfig.models?.includes(request.model)) return { status: "blocked", reason: "model_not_allowed" };
  if (typeof providerConfig.credential_env === "string" && !credential) {
    return { status: "blocked", reason: "provider_credential_missing" };
  }

  const adapter = registry?.get(providerId);
  if (!adapter) return { status: "blocked", reason: "provider_adapter_unavailable" };

  const raw = await adapter.execute({ request, credential, context });
  if (!raw || !ALLOWED_STATUSES.has(raw.status)) {
    return { status: "failed", reason: "provider_returned_invalid_result" };
  }
  return {
    status: raw.status,
    execution_id: request.execution_id,
    task_id: request.task_id,
    provider: providerId,
    model: request.model,
    changed_files: Array.isArray(raw.changed_files) ? raw.changed_files : [],
    tests: Array.isArray(raw.tests) ? raw.tests : [],
    artifacts: Array.isArray(raw.artifacts) ? raw.artifacts : [],
    limitations: Array.isArray(raw.limitations) ? raw.limitations : [],
    ...(raw.error ? { error: "provider_execution_failed" } : {})
  };
}
