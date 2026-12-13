import test from "node:test";
import assert from "node:assert/strict";
import { finalExecutionResult, isNoWorkFailure } from "../core/policies/execution-outcome.mjs";

test("selects the last normalized result event", () => {
  const events = [{ type: "start" }, { type: "result", is_error: false }, { type: "progress" }, { type: "result", is_error: true }];
  assert.equal(finalExecutionResult(events).is_error, true);
  assert.equal(finalExecutionResult([]), null);
  assert.equal(finalExecutionResult(null), null);
});

test("detects missing results and immediate zero-cost errors", () => {
  assert.equal(isNoWorkFailure(null), true);
  assert.equal(isNoWorkFailure({ type: "result", is_error: true, num_turns: 1, total_cost_usd: 0 }), true);
  assert.equal(isNoWorkFailure({ type: "result", is_error: true, num_turns: 0 }), true);
});

test("does not classify successful or substantive failures as no-work", () => {
  assert.equal(isNoWorkFailure({ type: "result", is_error: false, num_turns: 0 }), false);
  assert.equal(isNoWorkFailure({ type: "result", is_error: true, num_turns: 2, total_cost_usd: 0 }), false);
  assert.equal(isNoWorkFailure({ type: "result", is_error: true, num_turns: 1, total_cost_usd: 0.01 }), false);
});

test("supports provider-normalized thresholds and cost field", () => {
  assert.equal(isNoWorkFailure({ is_error: true, num_turns: 2, total_cost: 0 }, { maxTurns: 2 }), true);
  assert.equal(isNoWorkFailure({ is_error: true, num_turns: 1, total_cost: 0.11 }, { maxCost: 0.1 }), false);
});
