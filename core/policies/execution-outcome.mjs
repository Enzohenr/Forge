/**
 * Normalize provider execution events before deciding whether a run failed before doing useful work.
 * Providers must map their native usage/result fields into this minimal contract.
 */
export function finalExecutionResult(events = []) {
  if (!Array.isArray(events)) return null;
  return [...events].reverse().find((event) => event?.type === "result") ?? null;
}

export function isNoWorkFailure(result, { maxTurns = 1, maxCost = 0 } = {}) {
  if (!result) return true;
  if (result.is_error !== true) return false;
  return (result.num_turns ?? 0) <= maxTurns && !((result.total_cost ?? result.total_cost_usd ?? 0) > maxCost);
}
