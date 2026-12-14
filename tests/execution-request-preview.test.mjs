import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { previewExecutionRequest } from "../core/policies/execution-request-preview.mjs";

const issue = (...labels) => ({ number: 2, state: "open", labels });
const config = {
  execution: {
    profiles: { default: "developer" },
    blocking_labels: ["status:blocked"],
    budgets: { default: { max_steps: 10 } },
    models: {
      default: { provider: "alpha", id: "one" },
      balanced: { provider: "beta", id: "two" },
    },
  },
  providers: { alpha: { enabled: true, models: ["one"] }, beta: { enabled: true, models: ["two"] } },
};
const check = (...labels) => previewExecutionRequest({ issue: issue(...labels), config });
test("choosing and requesting are independent; neither authorizes or dispatches", () => {
  for (const provider of ["alpha", "beta"]) for (const requested of [true, false]) {
    const route = check({name: "provider:" + provider}, ...(requested ? ["forge:request"] : []));
    assert.equal(route.status, "selected");
    assert.equal(route.provider, provider);
    assert.equal(route.requested, requested);
    assert.equal(route.authorized, false);
    assert.equal(route.dispatch, false);
    assert.equal(route.dry_run, true);
  }
});
test("missing, conflicting and unknown providers never fall back", () => {
  assert.equal(check("forge:request").reason, "missing_provider");
  assert.equal(check("provider:alpha","provider:beta").reason, "conflicting_providers");
  assert.equal(check("provider:constructor").reason, "unknown_provider");
});
test("model labels must match the selected provider", () => {
  assert.equal(check("provider:alpha","model:unknown").reason, "unknown_model");
  assert.equal(check("provider:alpha","model:balanced").reason, "model_provider_mismatch");
  assert.equal(check("provider:beta","model:balanced","model:default").reason, "conflicting_models");
  assert.equal(check("provider:beta","model:balanced").model, "two");
  const multiple = structuredClone(config);
  multiple.execution.models.other = { provider: "beta", id: "three" };
  assert.equal(previewExecutionRequest({ issue: issue("provider:beta"), config: multiple }).reason, "provider_model_required");
});
test("respects blocked issues and disabled providers", () => {
  assert.equal(check("provider:alpha","status:blocked").reason, "blocking_labels");
  const disabled = structuredClone(config);
  disabled.providers.alpha.enabled = false;
  assert.equal(previewExecutionRequest({ issue: issue("provider:alpha"), config: disabled }).reason, "provider_disabled");
  assert.equal(previewExecutionRequest({ issue: {...issue("provider:alpha"), state: "closed"}, config }).reason, "not_an_open_issue");
});
test("standalone CLI can preview without credentials or host", () => {
  const script = fileURLToPath(new URL("../bin/forge-preview-request.mjs", import.meta.url));
  const ok = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ issue: issue("provider:alpha","forge:request"), config }),
    encoding: "utf8", env: {},
  });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).dispatch, false);
  const invalid = spawnSync(process.execPath, [script], { input: "{", encoding: "utf8", env: {} });
  assert.equal(invalid.status, 1);
});
