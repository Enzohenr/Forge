/**
 * Pure branch-retention policy.
 * This module never deletes branches. A repository adapter must execute any approved action.
 */
export function evaluateBranchCleanup({
  branch,
  protectedBranches = [],
  reservedBranches = ["main", "master", "develop"],
  reservedPrefixes = ["checkpoint/"],
  pullRequestQuerySucceeded = true,
  pullRequests = [],
  tipCommit,
  baseBranches = [],
} = {}) {
  const keep = (reason) => ({ action: "keep", reason });

  if (!branch || branch === "HEAD") return keep("invalid_or_head_ref");
  if (reservedBranches.includes(branch) || reservedPrefixes.some((prefix) => branch.startsWith(prefix))) {
    return keep("reserved_branch");
  }
  if (protectedBranches.includes(branch)) return keep("protected_branch");
  if (!pullRequestQuerySucceeded) return keep("pull_request_state_unknown");
  if (pullRequests.some((pr) => pr.state === "open")) return keep("open_pull_request");

  const integratedInto = baseBranches.find((base) => base.containsTip === true);
  if (integratedInto) return { action: "delete_candidate", reason: "tip_integrated_into_base", base: integratedInto.name };

  const mergedAtTip = pullRequests.find((pr) => pr.state === "closed" && pr.mergedAt && pr.headSha === tipCommit);
  if (mergedAtTip) return { action: "delete_candidate", reason: "merged_pull_request_at_branch_tip", pull_request: mergedAtTip.number };

  if (pullRequests.some((pr) => pr.state === "closed" && !pr.mergedAt)) return keep("closed_unmerged_pull_request");
  if (pullRequests.some((pr) => pr.mergedAt)) return keep("commits_after_merge");
  return keep("no_integration_evidence");
}
