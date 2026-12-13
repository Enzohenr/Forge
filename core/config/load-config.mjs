import { readFile } from "node:fs/promises";

const REQUIRED_ROOT = ["forge", "project", "repository", "workflow", "execution", "providers", "integrations"];

function issue(path, message) {
  return { path, message };
}

export function validateConfigReferences(config, { profileIds } = {}) {
  const errors = [];
  const models = config?.execution?.models ?? {};
  const providers = config?.providers ?? {};
  const profiles = config?.execution?.profiles ?? {};
  const budgets = config?.execution?.budgets ?? {};

  for (const key of REQUIRED_ROOT) {
    if (!(key in (config ?? {}))) errors.push(issue(key, "Required configuration section is missing"));
  }

  for (const [modelKey, model] of Object.entries(models)) {
    if (!providers[model.provider]) errors.push(issue(`execution.models.${modelKey}.provider`, `Unknown provider: ${model.provider}`));
    else if (!providers[model.provider].models?.includes(model.id)) {
      errors.push(issue(`execution.models.${modelKey}.id`, `Model ${model.id} is not allowed by provider ${model.provider}`));
    }
  }

  for (const [profileKey, profileId] of Object.entries({ default: profiles.default, audit: profiles.audit, ...(profiles.workstreams ?? {}) })) {
    if (profileId && profileIds && !profileIds.includes(profileId)) {
      errors.push(issue(`execution.profiles.${profileKey}`, `Profile file not found: ${profileId}`));
    }
  }

  if (!models.default) errors.push(issue("execution.models.default", "A default model is required"));
  if (!budgets.default) errors.push(issue("execution.budgets.default", "A default budget is required"));

  const defaultModel = models.default;
  if (defaultModel && providers[defaultModel.provider] && providers[defaultModel.provider].enabled !== true) {
    // A disabled provider is valid configuration; it simply makes execution unavailable.
  }

  return { valid: errors.length === 0, errors };
}

export async function loadForgeConfig({
  path = ".forge/config.yml",
  readFileImpl = readFile,
  parseYaml,
  validateSchema,
  schema,
  profileIds
} = {}) {
  if (typeof parseYaml !== "function") throw new TypeError("A YAML parser must be supplied by the host adapter");
  if (typeof validateSchema !== "function") throw new TypeError("A JSON Schema validator must be supplied by the host adapter");
  const source = await readFileImpl(path, "utf8");
  const config = parseYaml(source);
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new TypeError("Forge configuration must be a YAML object");
  }
  const schemaResult = await validateSchema(schema, config);
  const schemaErrors = Array.isArray(schemaResult) ? schemaResult : schemaResult?.errors ?? [];
  if (schemaResult === false || schemaErrors.length) {
    const details = schemaErrors.map((item) => item.message ?? String(item)).join("; ");
    throw new Error(`Forge configuration does not match its schema${details ? `: ${details}` : ""}`);
  }
  const references = validateConfigReferences(config, { profileIds });
  if (!references.valid) {
    throw new Error(`Forge configuration has invalid references: ${references.errors.map((item) => `${item.path}: ${item.message}`).join("; ")}`);
  }
  return Object.freeze(config);
}
