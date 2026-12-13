import { setTimeout as delay } from "node:timers/promises";

const SAFE_ID = /^[A-Za-z0-9._-]{1,100}$/;
const TERMINAL = new Set(["succeeded", "failed", "cancelled", "timed_out"]);

function validAuthorization(authorization) {
  return authorization?.approved === true &&
    typeof authorization.actor === "string" && authorization.actor.trim().length > 0 &&
    Number.isFinite(Date.parse(authorization.timestamp));
}

function mapRun(run) {
  if (run.status !== "completed") {
    if (run.status === "queued" || run.status === "requested" || run.status === "waiting") return "queued";
    if (run.status === "in_progress") return "running";
    return "unknown";
  }
  if (run.conclusion === "success") return "succeeded";
  if (run.conclusion === "cancelled") return "cancelled";
  if (run.conclusion === "timed_out") return "timed_out";
  return "failed";
}

function validateResult(result, executionId, taskId) {
  return Boolean(
    result && typeof result === "object" && !Array.isArray(result) &&
    result.execution_id === executionId && result.task_id === taskId &&
    ["succeeded", "incomplete", "failed", "cancelled", "blocked"].includes(result.status) &&
    Array.isArray(result.changed_files) &&
    Array.isArray(result.tests) &&
    Array.isArray(result.artifacts) &&
    Array.isArray(result.limitations)
  );
}

/** GitHub Actions lifecycle adapter. Dispatch is disabled by default. */
export function createGitHubActionsExecutionAdapter({
  github, store, repository, workflowId, ref = "main",
  dispatchEnabled = false, clock = () => Date.now()
} = {}) {
  const [owner, name] = typeof repository === "string" ? repository.split("/") : [];
  const required = ["dispatchWorkflow", "listWorkflowRuns", "cancelWorkflowRun", "getExecutionArtifact"];
  if (!owner || !name || repository.split("/").length !== 2 || !workflowId ||
      required.some((method) => typeof github?.[method] !== "function") ||
      typeof store?.get !== "function" || typeof store?.set !== "function") {
    throw new TypeError("github_actions_adapter_dependencies_invalid");
  }

  async function findRun(record) {
    const response = await github.listWorkflowRuns({
      owner, repo: name, workflow_id: workflowId, branch: record.ref, event: "workflow_dispatch"
    });
    const runs = Array.isArray(response?.workflow_runs) ? response.workflow_runs : [];
    const title = `Forge execution: ${record.execution_id}`;
    const matches = runs.filter((run) =>
      run && run.display_title === title && run.head_branch === record.ref &&
      Number.isFinite(Date.parse(run.created_at)) &&
      Date.parse(run.created_at) >= Date.parse(record.dispatched_at)
    );
    if (matches.length > 1) return { ambiguous: true };
    return { run: matches[0] ?? null };
  }

  return Object.freeze({
    async start(request) {
      if (dispatchEnabled !== true) return { status: "blocked", reason: "github_actions_dispatch_disabled" };
      if (!request || !SAFE_ID.test(request.execution_id ?? "") || !SAFE_ID.test(request.task_id ?? "") ||
          !validAuthorization(request.authorization)) {
        return { status: "blocked", reason: "execution_request_invalid" };
      }

      const key = `github-actions:${request.execution_id}`;
      const record = {
        execution_id: request.execution_id,
        task_id: request.task_id,
        state: "dispatching",
        workflow_id: workflowId,
        ref,
        dispatched_at: new Date(Math.floor(clock() / 1000) * 1000).toISOString()
      };
      if (typeof store.createIfAbsent === "function") {
        const reservation = await store.createIfAbsent(key, record);
        if (!reservation.created) {
          return { status: "accepted", duplicate: true, execution_id: request.execution_id, state: reservation.value.state };
        }
      } else {
        const existing = await store.get(key);
        if (existing) return { status: "accepted", duplicate: true, execution_id: request.execution_id, state: existing.state };
        await store.set(key, record);
      }
      try {
        await github.dispatchWorkflow({
          owner, repo: name, workflow_id: workflowId, ref,
          inputs: { forge_execution_id: request.execution_id, forge_task_id: request.task_id }
        });
        await store.set(key, { ...record, state: "queued" });
        return { status: "accepted", duplicate: false, execution_id: request.execution_id, state: "queued" };
      } catch {
        await store.set(key, { ...record, state: "dispatch_unknown" });
        return { status: "unknown", execution_id: request.execution_id, reason: "workflow_dispatch_result_unknown" };
      }
    },

    async getStatus({ execution_id: executionId } = {}) {
      if (!SAFE_ID.test(executionId ?? "")) return { status: "blocked", reason: "execution_id_invalid" };
      const record = await store.get(`github-actions:${executionId}`);
      if (!record) return { status: "not_found", execution_id: executionId };
      if (record.state === "dispatch_unknown") return { status: "unknown", execution_id: executionId };
      const found = await findRun(record);
      if (found.ambiguous) return { status: "incomplete", execution_id: executionId, reason: "workflow_run_correlation_ambiguous" };
      if (!found.run) return { status: record.state === "queued" ? "queued" : "unknown", execution_id: executionId };
      const status = mapRun(found.run);
      await store.set(`github-actions:${executionId}`, { ...record, run_id: found.run.id, state: status });
      return {
        status, execution_id: executionId, run_id: found.run.id,
        url: found.run.html_url ?? null, conclusion: found.run.conclusion ?? null
      };
    },

    async cancel({ execution_id: executionId } = {}) {
      const current = await this.getStatus({ execution_id: executionId });
      if (!current.run_id || TERMINAL.has(current.status)) return current;
      await github.cancelWorkflowRun({ owner, repo: name, run_id: current.run_id });
      return { status: "cancellation_requested", execution_id: executionId, run_id: current.run_id };
    },

    async collectResult({ execution_id: executionId } = {}) {
      const current = await this.getStatus({ execution_id: executionId });
      if (current.status !== "succeeded") {
        return { status: "unavailable", execution_id: executionId, reason: "workflow_not_successful" };
      }
      const key = `github-actions:${executionId}`;
      const record = await store.get(key);
      if (!record) return { status: "unavailable", execution_id: executionId, reason: "execution_record_missing" };
      const artifact = await github.getExecutionArtifact({
        owner, repo: name, run_id: current.run_id,
        artifact_name: `forge-result-${executionId}`
      });
      if (!validateResult(artifact, executionId, record.task_id)) {
        return { status: "invalid", execution_id: executionId, reason: "execution_artifact_invalid" };
      }
      await store.set(key, {
        ...record, state: current.status, result: artifact,
        result_collected_at: new Date(clock()).toISOString()
      });
      return { status: "available", result: artifact, run_id: current.run_id };
    },
    async waitForResult({
      execution_id: executionId, pollIntervalMs = 3000, timeoutMs = 600000, signal
    } = {}) {
      if (!SAFE_ID.test(executionId ?? "") ||
          !Number.isInteger(pollIntervalMs) || pollIntervalMs < 250 || pollIntervalMs > 60000 ||
          !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 3600000) {
        return { status: "blocked", reason: "execution_polling_arguments_invalid" };
      }
      const deadline = Date.now() + timeoutMs;
      while (true) {
        if (signal?.aborted) return { status: "cancelled", execution_id: executionId, reason: "polling_aborted" };
        const current = await this.getStatus({ execution_id: executionId });
        if (current.status === "succeeded") return this.collectResult({ execution_id: executionId });
        if (["failed", "cancelled", "timed_out", "blocked", "incomplete", "unknown", "not_found"].includes(current.status)) {
          return { status: "unavailable", execution_id: executionId, workflow_status: current.status, reason: current.reason ?? "workflow_not_successful" };
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) return { status: "timeout", execution_id: executionId, workflow_status: current.status };
        try {
          await delay(Math.min(pollIntervalMs, remaining), undefined, { signal });
        } catch (error) {
          if (error?.name === "AbortError") return { status: "cancelled", execution_id: executionId, reason: "polling_aborted" };
          throw error;
        }
      }
    }
  });
}
