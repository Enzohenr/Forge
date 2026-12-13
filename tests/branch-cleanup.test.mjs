import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBranchCleanup } from "../core/policies/branch-cleanup.mjs";

test("keeps reserved, protected and uncertain branches", () => {
  assert.equal(evaluateBranchCleanup({ branch: "main" }).reason, "reserved_branch");
  assert.equal(evaluateBranchCleanup({ branch: "checkpoint/recovery" }).reason, "reserved_branch");
  assert.equal(evaluateBranchCleanup({ branch: "release/x", protectedBranches: ["release/x"] }).reason, "protected_branch");
  assert.equal(evaluateBranchCleanup({ branch: "feature/x", pullRequestQuerySucceeded: false }).reason, "pull_request_state_unknown");
});

test("keeps branches with open or closed-unmerged pull requests", () => {
  assert.equal(evaluateBranchCleanup({ branch: "feature/x", pullRequests: [{ state: "open" }] }).reason, "open_pull_request");
  assert.equal(evaluateBranchCleanup({ branch: "feature/x", pullRequests: [{ state: "closed", mergedAt: null }] }).reason, "closed_unmerged_pull_request");
});

test("offers deletion only with verifiable integration evidence", () => {
  const integrated = evaluateBranchCleanup({ branch: "feature/x", baseBranches: [{ name: "main", containsTip: true }] });
  assert.deepEqual(integrated, { action: "delete_candidate", reason: "tip_integrated_into_base", base: "main" });

  const mergedAtTip = evaluateBranchCleanup({
    branch: "feature/x", tipCommit: "abc",
    pullRequests: [{ number: 42, state: "closed", mergedAt: "2026-12-12T00:00:00Z", headSha: "abc" }],
  });
  assert.equal(mergedAtTip.action, "delete_candidate");
  assert.equal(mergedAtTip.pull_request, 42);

  assert.equal(evaluateBranchCleanup({
    branch: "feature/x", tipCommit: "new",
    pullRequests: [{ state: "closed", mergedAt: "2026-12-12T00:00:00Z", headSha: "old" }],
  }).reason, "commits_after_merge");
});

test("keeps branches without integration evidence", () => {
  assert.equal(evaluateBranchCleanup({ branch: "feature/x" }).reason, "no_integration_evidence");
});
