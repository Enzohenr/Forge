import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubActionsRestClient } from "../adapters/github/rest-client.mjs";

function response({ ok = true, status = 200, body = {} } = {}) {
  return {
    ok, status,
    async json() { return body; }
  };
}

function makeClient(fetchImpl, decodeArtifact = async () => ({ status: "blocked" })) {
  return createGitHubActionsRestClient({
    tokenProvider: async () => "test-token-never-return-this",
    fetch: fetchImpl,
    apiBaseUrl: "https://api.github.test",
    decodeArtifact
  });
}

test("dispatch sends only the workflow ref and explicit inputs", async () => {
  let request;
  const client = makeClient(async (url, options) => {
    request = { url: String(url), options };
    return response({ status: 204 });
  });
  const result = await client.dispatchWorkflow({
    owner: "Enzohenr", repo: "Forge", workflow_id: "preflight.yml",
    ref: "architecture/execution-modes",
    inputs: { forge_execution_id: "exec-01", forge_task_id: "task-01" }
  });
  assert.deepEqual(result, { accepted: true });
  assert.match(request.url, /actions\/workflows\/preflight\.yml\/dispatches$/);
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body), {
    ref: "architecture/execution-modes",
    inputs: { forge_execution_id: "exec-01", forge_task_id: "task-01" }
  });
  assert.equal(request.options.headers.Authorization, "Bearer test-token-never-return-this");
  assert.equal(request.options.headers["X-GitHub-Api-Version"], "2022-11-28");
});

test("lists workflow runs with branch and event filters", async () => {
  let requestedUrl;
  const client = makeClient(async (url) => {
    requestedUrl = String(url);
    return response({ body: { workflow_runs: [{ id: 7 }] } });
  });
  const result = await client.listWorkflowRuns({
    owner: "Enzohenr", repo: "Forge", workflow_id: "preflight.yml",
    branch: "main", event: "workflow_dispatch"
  });
  assert.equal(result.workflow_runs[0].id, 7);
  assert.match(requestedUrl, /branch=main/);
  assert.match(requestedUrl, /event=workflow_dispatch/);
});

test("cancels only a positive integer workflow run", async () => {
  let request;
  const client = makeClient(async (url, options) => {
    request = { url: String(url), options };
    return response({ status: 202 });
  });
  assert.deepEqual(await client.cancelWorkflowRun({
    owner: "Enzohenr", repo: "Forge", run_id: 123
  }), { accepted: true });
  assert.match(request.url, /actions\/runs\/123\/cancel$/);
  assert.equal(request.options.method, "POST");
  await assert.rejects(() => client.cancelWorkflowRun({
    owner: "Enzohenr", repo: "Forge", run_id: -1
  }), /github_run_id_invalid/);
});

test("retrieves one exact, unexpired artifact and delegates ZIP decoding", async () => {
  const calls = [];
  const client = makeClient(async (url) => {
    calls.push(String(url));
    if (String(url).includes("/artifacts?")) {
      return response({ body: { artifacts: [
        { id: 44, name: "forge-result-exec-01", expired: false }
      ] } });
    }
    return response({ body: {} });
  }, async (archive, metadata) => ({
    decoded: true, metadata, responseOk: archive.ok
  }));
  const result = await client.getExecutionArtifact({
    owner: "Enzohenr", repo: "Forge", run_id: 123,
    artifact_name: "forge-result-exec-01"
  });
  assert.equal(result.decoded, true);
  assert.deepEqual(result.metadata, {
    artifact_id: 44, artifact_name: "forge-result-exec-01", run_id: 123
  });
  assert.match(calls[1], /actions\/artifacts\/44\/zip$/);
});

test("fails closed when artifact lookup is missing or ambiguous", async () => {
  const missing = makeClient(async () => response({ body: { artifacts: [] } }));
  await assert.rejects(() => missing.getExecutionArtifact({
    owner: "Enzohenr", repo: "Forge", run_id: 123, artifact_name: "expected"
  }), /github_artifact_not_found/);

  const ambiguous = makeClient(async () => response({ body: { artifacts: [
    { id: 1, name: "expected", expired: false },
    { id: 2, name: "expected", expired: false }
  ] } }));
  await assert.rejects(() => ambiguous.getExecutionArtifact({
    owner: "Enzohenr", repo: "Forge", run_id: 123, artifact_name: "expected"
  }), /github_artifact_ambiguous/);
});

test("does not disclose token when GitHub responds with an error", async () => {
  const client = makeClient(async () => response({ ok: false, status: 403 }));
  await assert.rejects(
    () => client.listWorkflowRuns({
      owner: "Enzohenr", repo: "Forge", workflow_id: "preflight.yml"
    }),
    (error) => error.message === "github_api_get_failed_403" &&
      !error.message.includes("test-token-never-return-this")
  );
});

test("requires an injected token provider, fetch and ZIP decoder", () => {
  assert.throws(() => createGitHubActionsRestClient(), /github_rest_client_dependencies_invalid/);
  assert.throws(() => createGitHubActionsRestClient({
    tokenProvider: async () => "token", fetch: async () => response()
  }), /github_rest_client_dependencies_invalid/);
});
