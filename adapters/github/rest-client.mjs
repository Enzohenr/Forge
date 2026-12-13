const API_VERSION = "2022-11-28";

function assertSegment(value, label) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_.-]+$/.test(value)) {
    throw new TypeError(`github_request_${label}_invalid`);
  }
  return value;
}

function assertResponse(response, operation) {
  if (!response || response.ok !== true) {
    const status = Number.isInteger(response?.status) ? response.status : 0;
    throw new Error(`github_api_${operation}_failed_${status}`);
  }
}

function parseJson(response, operation) {
  return response.json().catch(() => {
    throw new Error(`github_api_${operation}_invalid_json`);
  });
}

/**
 * Minimal GitHub REST client for the Forge Actions execution adapter.
 *
 * Credentials are obtained lazily from tokenProvider and are never returned
 * or included in thrown error messages. Artifact ZIP decoding is injected so
 * Forge Core does not acquire a ZIP dependency.
 */
export function createGitHubActionsRestClient({
  tokenProvider,
  fetch: fetchImpl = globalThis.fetch,
  apiBaseUrl = "https://api.github.com",
  decodeArtifact
} = {}) {
  if (typeof tokenProvider !== "function" || typeof fetchImpl !== "function" ||
      typeof decodeArtifact !== "function") {
    throw new TypeError("github_rest_client_dependencies_invalid");
  }

  const base = new URL(apiBaseUrl);
  if (!["https:", "http:"].includes(base.protocol) ||
      (base.protocol === "http:" && !["localhost", "127.0.0.1"].includes(base.hostname))) {
    throw new TypeError("github_rest_client_api_url_invalid");
  }

  async function request(path, { method = "GET", body, accept = "application/vnd.github+json" } = {}) {
    const token = await tokenProvider();
    if (typeof token !== "string" || token.trim().length === 0) {
      throw new Error("github_token_unavailable");
    }
    const headers = {
      Accept: accept,
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": API_VERSION
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetchImpl(new URL(path.replace(/^\//, ""), base.href.endsWith("/") ? base : `${base.href}/`), {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    assertResponse(response, method.toLowerCase());
    return response;
  }

  return Object.freeze({
    async dispatchWorkflow({ owner, repo, workflow_id, ref, inputs }) {
      assertSegment(owner, "owner");
      assertSegment(repo, "repo");
      assertSegment(workflow_id, "workflow");
      if (typeof ref !== "string" || ref.length === 0 || typeof inputs !== "object" || inputs === null) {
        throw new TypeError("github_dispatch_arguments_invalid");
      }
      await request(`repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow_id)}/dispatches`, {
        method: "POST", body: { ref, inputs }
      });
      return { accepted: true };
    },

    async listWorkflowRuns({ owner, repo, workflow_id, branch, event }) {
      assertSegment(owner, "owner");
      assertSegment(repo, "repo");
      assertSegment(workflow_id, "workflow");
      const query = new URLSearchParams({ per_page: "100" });
      if (branch) query.set("branch", branch);
      if (event) query.set("event", event);
      const response = await request(
        `repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow_id)}/runs?${query}`
      );
      return parseJson(response, "list_runs");
    },

    async cancelWorkflowRun({ owner, repo, run_id }) {
      assertSegment(owner, "owner");
      assertSegment(repo, "repo");
      if (!Number.isSafeInteger(run_id) || run_id <= 0) throw new TypeError("github_run_id_invalid");
      await request(`repos/${owner}/${repo}/actions/runs/${run_id}/cancel`, { method: "POST" });
      return { accepted: true };
    },

    async getExecutionArtifact({ owner, repo, run_id, artifact_name }) {
      assertSegment(owner, "owner");
      assertSegment(repo, "repo");
      if (!Number.isSafeInteger(run_id) || run_id <= 0 ||
          typeof artifact_name !== "string" || artifact_name.length === 0) {
        throw new TypeError("github_artifact_arguments_invalid");
      }
      const listingResponse = await request(
        `repos/${owner}/${repo}/actions/runs/${run_id}/artifacts?per_page=100`
      );
      const listing = await parseJson(listingResponse, "list_artifacts");
      const matches = (Array.isArray(listing?.artifacts) ? listing.artifacts : [])
        .filter((item) => item?.name === artifact_name && item?.expired !== true);
      if (matches.length !== 1 || !Number.isSafeInteger(matches[0]?.id)) {
        throw new Error(matches.length > 1 ? "github_artifact_ambiguous" : "github_artifact_not_found");
      }
      const archiveResponse = await request(
        `repos/${owner}/${repo}/actions/artifacts/${matches[0].id}/zip`,
        { accept: "application/vnd.github+json" }
      );
      return decodeArtifact(archiveResponse, {
        artifact_id: matches[0].id,
        artifact_name: matches[0].name,
        run_id
      });
    }
  });
}
