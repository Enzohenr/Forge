import test from "node:test";
import assert from "node:assert/strict";
import { loadForgeConfig, validateConfigReferences } from "../core/config/load-config.mjs";

const config = {
  forge: { schema_version: 1 },
  project: { id: "demo", name: "Demo" },
  repository: { provider: "github", base_branch: "main" },
  workflow: { require_human_authorization: true },
  execution: {
    profiles: { default: "developer", audit: "auditor", workstreams: { backend: "backend-dev" } },
    models: { default: { provider: "local", id: "model-a" } },
    budgets: { default: { max_steps: 10, timeout_minutes: 5 } }
  },
  providers: { local: { enabled: false, models: ["model-a"] } },
  integrations: {}
};

test("cross-reference validation accepts known provider/model/profile references", () => {
  assert.deepEqual(validateConfigReferences(config, { profileIds: ["developer", "auditor", "backend-dev"] }), { valid: true, errors: [] });
});

test("cross-reference validation rejects unknown providers and models", () => {
  const invalid = structuredClone(config);
  invalid.execution.models.default.provider = "missing";
  assert.equal(validateConfigReferences(invalid).valid, false);
});

test("loader requires parser and schema validator adapters and validates in order", async () => {
  const calls = [];
  const result = await loadForgeConfig({
    path: "config.yml",
    readFileImpl: async () => "yaml",
    parseYaml: (source) => { calls.push("parse"); assert.equal(source, "yaml"); return config; },
    validateSchema: (schema, value) => { calls.push("schema"); assert.equal(value, config); return { errors: [] }; },
    schema: {},
    profileIds: ["developer", "auditor", "backend-dev"]
  });
  assert.equal(result.project.id, "demo");
  assert.deepEqual(calls, ["parse", "schema"]);
});

test("loader fails closed when schema validation fails", async () => {
  await assert.rejects(() => loadForgeConfig({
    readFileImpl: async () => "yaml",
    parseYaml: () => config,
    validateSchema: () => ({ errors: [{ message: "invalid" }] }),
    schema: {}
  }), /does not match its schema/);
});
