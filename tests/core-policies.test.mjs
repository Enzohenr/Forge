import test from "node:test";
import assert from "node:assert/strict";
import { resolveExecution } from "../core/policies/execution-selection.mjs";
import { evaluateDependencyRelease, evaluateDispatch } from "../core/policies/dependencies.mjs";

const config = {
  providers: { sample: { enabled: true, models: ["model-small", "model-strong"] } },
  execution: {
    audit_type: "audit",
    label_prefixes: { type: "type:", workstream: "workstream:", model: "model:", size: "size:" },
    profiles: { default: "developer", audit: "technical-auditor", workstreams: { backend: "backend-developer" } },
    models: { default: { provider: "sample", id: "model-small" }, strong: { provider: "sample", id: "model-strong" } },
    budgets: { default: { max_steps: 30 }, large: { max_steps: 80 } },
    blocking_labels: ["status:blocked", "status:waiting"],
  },
};

test("uses configured defaults", () => {
  const result = resolveExecution({ config });
  assert.equal(result.status, "selected");
  assert.equal(result.profile, "developer");
  assert.equal(result.model, "model-small");
  assert.deepEqual(result.budget, { max_steps: 30 });
});

test("resolves workstream, model and size from labels", () => {
  const result = resolveExecution({ config, labels: ["workstream:backend", "model:strong", "size:large", "type:feature"] });
  assert.equal(result.profile, "backend-developer");
  assert.equal(result.model, "model-strong");
  assert.equal(result.budget.max_steps, 80);
});

test("audit task selects the independent audit profile", () => {
  const result = resolveExecution({ config, labels: ["type:audit", "workstream:backend"] });
  assert.equal(result.profile, "technical-auditor");
});

test("blocking labels prevent execution selection", () => {
  assert.equal(resolveExecution({ config, labels: ["status:blocked"] }).reason, "blocking_labels");
});

test("disabled and unapproved models fail closed", () => {
  const disabled = structuredClone(config);
  disabled.providers.sample.enabled = false;
  assert.equal(resolveExecution({ config: disabled }).reason, "provider_disabled");
  const unapproved = structuredClone(config);
  unapproved.providers.sample.models = ["model-strong"];
  assert.equal(resolveExecution({ config: unapproved }).reason, "model_not_allowed");
});

test("missing profile, model or budget blocks selection", () => {
  const noProfile = structuredClone(config);
  noProfile.execution.profiles.default = undefined;
  assert.equal(resolveExecution({ config: noProfile }).reason, "profile_not_configured");
  const noModel = structuredClone(config);
  noModel.execution.models.default = undefined;
  assert.equal(resolveExecution({ config: noModel }).reason, "model_not_configured");
  const noBudget = structuredClone(config);
  noBudget.execution.budgets.default = undefined;
  assert.equal(resolveExecution({ config: noBudget }).reason, "budget_not_configured");
});

test("release requires an open waiting task and verified completed dependencies", () => {
  const task = { state: "open", waiting_for_dependencies: true };
  const complete = [{ id: "A", state: "closed", completion_verified: true }];
  assert.equal(evaluateDependencyRelease({ task, dependencies: complete }).releasable, true);
  assert.equal(evaluateDependencyRelease({ task: { ...task, state: "closed" }, dependencies: complete }).reason, "task_not_open");
  assert.equal(evaluateDependencyRelease({ task, dependencies: [{ id: "A", state: "open" }] }).reason, "dependencies_open");
  assert.equal(evaluateDependencyRelease({ task, dependencies: [{ id: "A", state: "closed" }] }).reason, "completion_not_verified");
  assert.equal(evaluateDependencyRelease({ task, dependencies: [{ id: "A", state: "closed", completion_reason: "not_planned", completion_verified: true }] }).reason, "dependency_not_planned");
});

test("dispatch requires fresh authorization, dependency event and successful CI", () => {
  const base = {
    executionRequested: true, authorized: true, releaseTrigger: "dependency_completed",
    executionRequestedAt: "2026-12-12T12:00:00Z", waitingSince: "2026-12-12T11:00:00Z", ciStatus: "success",
  };
  assert.equal(evaluateDispatch(base).dispatch, true);
  assert.equal(evaluateDispatch({ ...base, authorized: false }).reason, "execution_not_authorized");
  assert.equal(evaluateDispatch({ ...base, executionRequestedAt: "2026-12-12T10:00:00Z" }).reason, "authorization_predates_waiting_period");
  assert.equal(evaluateDispatch({ ...base, ciStatus: "failure" }).reason, "ci_not_successful");
  assert.equal(evaluateDispatch({ ...base, ciStatus: null }).reason, "ci_status_unknown");
  assert.equal(evaluateDispatch({ ...base, releaseTrigger: "manual_sweep" }).reason, "release_not_event_triggered");
});
