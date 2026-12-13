/**
 * Provider-neutral dependency decisions. Adapters supply verified evidence.
 * No repository API calls or workflow dispatches are performed here.
 */
const isClosed = (dependency) => dependency?.state === "closed";

export function evaluateDependencyRelease({ task, dependencies = [], requireEvidence = true } = {}) {
  const no = (reason, dependencyIds = []) => ({ releasable: false, reason, dependency_ids: dependencyIds });
  if (task?.state !== "open") return no("task_not_open");
  if (!task?.waiting_for_dependencies) return no("task_not_waiting");
  if (!dependencies.length) return no("no_dependencies");

  const open = dependencies.filter((dependency) => !isClosed(dependency));
  if (open.length) return no("dependencies_open", open.map((d) => d.id));

  const notPlanned = dependencies.filter((dependency) => dependency.completion_reason === "not_planned");
  if (notPlanned.length) return no("dependency_not_planned", notPlanned.map((d) => d.id));

  const unverified = requireEvidence
    ? dependencies.filter((dependency) => dependency.completion_verified !== true)
    : [];
  if (unverified.length) return no("completion_not_verified", unverified.map((d) => d.id));

  return { releasable: true, reason: "all_dependencies_satisfied", dependency_ids: dependencies.map((d) => d.id) };
}

/**
 * Decide whether a released task may be dispatched. Timestamps may be ISO strings or epoch values.
 */
export function evaluateDispatch({
  executionRequested = false,
  authorized = false,
  releaseTrigger,
  executionRequestedAt,
  waitingSince,
  ciStatus,
  requireSuccessfulCi = true,
} = {}) {
  const no = (reason) => ({ dispatch: false, reason });
  if (!executionRequested) return no("execution_not_requested");
  if (!authorized) return no("execution_not_authorized");
  if (releaseTrigger !== "dependency_completed") return no("release_not_event_triggered");
  if (executionRequestedAt == null || waitingSince == null) return no("authorization_timestamps_missing");

  const requested = new Date(executionRequestedAt).getTime();
  const waiting = new Date(waitingSince).getTime();
  if (!Number.isFinite(requested) || !Number.isFinite(waiting)) return no("invalid_authorization_timestamps");
  if (requested < waiting) return no("authorization_predates_waiting_period");
  if (requireSuccessfulCi && ciStatus !== "success") {
    return no(ciStatus == null ? "ci_status_unknown" : "ci_not_successful");
  }
  return { dispatch: true, reason: "dispatch_authorized" };
}
