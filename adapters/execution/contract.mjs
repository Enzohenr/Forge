const REQUIRED_METHODS = ["start", "getStatus", "cancel", "collectResult"];

/** Common asynchronous execution lifecycle; authorization remains a host responsibility. */
export function createExecutionAdapterRegistry(entries = {}) {
  const registry = new Map(Object.entries(entries));
  for (const [id, adapter] of registry) {
    if (!id || REQUIRED_METHODS.some((method) => typeof adapter?.[method] !== "function")) {
      throw new TypeError("execution_adapter_contract_invalid");
    }
  }
  return Object.freeze({
    get(id) { return registry.get(id) ?? null; },
    ids() { return [...registry.keys()]; }
  });
}

/** Resolve a configured mode without starting a job. Fails closed by default. */
export function resolveExecutionAdapter({ config, registry, runtimeEnabled = false } = {}) {
  if (runtimeEnabled !== true || config?.execution?.runtime_enabled !== true) {
    return { status: "blocked", reason: "execution_runtime_disabled" };
  }
  const mode = config.execution.mode;
  if (!["github_actions", "native_backend"].includes(mode)) {
    return { status: "blocked", reason: "execution_mode_invalid" };
  }
  if (config.execution.adapters?.[mode]?.enabled !== true) {
    return { status: "blocked", reason: "execution_adapter_disabled", mode };
  }
  const adapter = registry?.get(mode);
  if (!adapter) return { status: "blocked", reason: "execution_adapter_unavailable", mode };
  return { status: "ready", mode, adapter };
}
