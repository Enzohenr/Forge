import { resolveExecution } from "./execution-selection.mjs";

export const EXECUTION_REQUEST_LABEL = "forge:request";
const PROVIDER_PREFIX = "provider:";
const own = (map, key) => Object.hasOwn(map ?? {}, key);
const matchingLabels = (labels, prefix) => [...new Set(
  labels.filter((label) => label.startsWith(prefix)).map((label) => label.slice(prefix.length)),
)];
const validModel = (model, provider) => model?.provider === provider &&
  typeof model.id === "string" && model.id.length > 0;

/** Preview candidate selection only. A request label is not authorization. */
export function previewExecutionRequest({ issue, config } = {}) {
  const no = (reason) => result({ status: "blocked", reason });
  const result = (data, requested = false) => ({
    ...data, requested, authorized: false, dry_run: true, dispatch: false,
  });
  if (!Number.isSafeInteger(issue?.number) || issue.number < 1 ||
      !Array.isArray(issue.labels)) return no("invalid_issue_metadata");
  if (issue.state !== "open" || issue.pull_request) return no("not_an_open_issue");
  const labels = issue.labels.map((label) => typeof label === "string" ? label : label?.name);
  if (labels.some((label) => typeof label !== "string")) return no("invalid_issue_labels");
  const requested = labels.includes(EXECUTION_REQUEST_LABEL);
  const block = (reason) => result({ status: "blocked", reason }, requested);
  const candidates = matchingLabels(labels, PROVIDER_PREFIX);
  if (candidates.length !== 1) return block(candidates.length ? "conflicting_providers" : "missing_provider");
  const [provider] = candidates;
  if (!provider || !own(config?.providers, provider)) return block("unknown_provider");

  const execution = config.execution ?? {};
  const prefix = execution.label_prefixes?.model ?? "model:";
  if (typeof prefix !== "string" || !prefix || prefix.startsWith(PROVIDER_PREFIX) ||
      PROVIDER_PREFIX.startsWith(prefix) || EXECUTION_REQUEST_LABEL.startsWith(prefix)) {
    return block("invalid_model_label_prefix");
  }
  const modelKeys = matchingLabels(labels, prefix);
  if (modelKeys.length > 1) return block("conflicting_models");
  const models = execution.models ?? {};
  let model;
  if (modelKeys.length) {
    if (!modelKeys[0] || !own(models, modelKeys[0])) return block("unknown_model");
    model = models[modelKeys[0]];
    if (!validModel(model, provider)) return block("model_provider_mismatch");
  } else if (own(models, "default") && validModel(models.default, provider)) {
    model = models.default;
  } else {
    const matches = new Map(Object.values(models).filter((item) => validModel(item, provider))
      .map((item) => [item.id, item]));
    if (matches.size !== 1) return block(matches.size ? "provider_model_required" : "provider_model_unconfigured");
    [model] = matches.values();
  }
  const selection = resolveExecution({
    labels: labels.filter((label) => !label.startsWith(prefix) ||
      (execution.blocking_labels ?? []).includes(label)),
    config: {
      ...config,
      execution: { ...execution, models: { default: model } },
    },
  });
  return result(selection, requested);
}
