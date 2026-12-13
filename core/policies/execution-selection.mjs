/**
 * Provider-neutral execution policy. No I/O is performed here.
 * Repository adapters supply labels and a validated project configuration.
 */
const valueForPrefix = (labels, prefix) => {
  const label = labels.find((item) => typeof item === "string" && item.startsWith(prefix));
  return label ? label.slice(prefix.length).trim() : undefined;
};

export function resolveExecution({ labels = [], config = {} } = {}) {
  const execution = config.execution ?? {};
  const prefixes = execution.label_prefixes ?? {};
  const profiles = execution.profiles ?? {};
  const models = execution.models ?? {};
  const budgets = execution.budgets ?? {};
  const blockedBy = (execution.blocking_labels ?? []).filter((label) => labels.includes(label));

  if (blockedBy.length) return { status: "blocked", reason: "blocking_labels", blocked_by: blockedBy };

  const taskType = valueForPrefix(labels, prefixes.type ?? "type:");
  const workstream = valueForPrefix(labels, prefixes.workstream ?? "workstream:");
  const modelKey = valueForPrefix(labels, prefixes.model ?? "model:");
  const sizeKey = valueForPrefix(labels, prefixes.size ?? "size:");

  const profile = taskType === (execution.audit_type ?? "audit")
    ? profiles.audit
    : (profiles.workstreams?.[workstream] ?? profiles.default);

  if (!profile) return { status: "blocked", reason: "profile_not_configured", workstream, task_type: taskType };

  const model = models[modelKey] ?? models.default;
  if (!model) return { status: "blocked", reason: "model_not_configured", profile };

  const provider = config.providers?.[model.provider];
  if (!provider || provider.enabled !== true) {
    return { status: "blocked", reason: "provider_disabled", provider: model.provider, profile };
  }
  if (!(provider.models ?? []).includes(model.id)) {
    return { status: "blocked", reason: "model_not_allowed", provider: model.provider, model: model.id };
  }

  const budget = budgets[sizeKey] ?? budgets.default;
  if (!budget) return { status: "blocked", reason: "budget_not_configured", size: sizeKey };

  return {
    status: "selected",
    profile,
    workstream,
    task_type: taskType,
    provider: model.provider,
    model: model.id,
    size: sizeKey,
    budget: structuredClone(budget),
  };
}
