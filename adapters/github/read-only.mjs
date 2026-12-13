const API_ORIGIN = "https://api.github.com";
const API_VERSION = "2022-11-28";

function assertRepoFullName(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)) {
    throw new TypeError("repository_full_name must use owner/name format");
  }
  return value;
}

function normalizeIssue(issue) {
  return {
    id: issue.id,
    number: issue.number,
    title: issue.title,
    body: issue.body ?? "",
    state: issue.state,
    state_reason: issue.state_reason ?? null,
    url: issue.html_url,
    author: issue.user?.login ?? null,
    labels: (issue.labels ?? []).map((label) => typeof label === "string" ? label : label.name),
    assignees: (issue.assignees ?? []).map((user) => user.login),
    milestone: issue.milestone?.title ?? null,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    closed_at: issue.closed_at ?? null,
    pull_request: Boolean(issue.pull_request)
  };
}

function normalizePullRequest(pr) {
  return {
    number: pr.number,
    title: pr.title,
    body: pr.body ?? "",
    state: pr.state,
    draft: Boolean(pr.draft),
    merged: Boolean(pr.merged),
    url: pr.html_url,
    author: pr.user?.login ?? null,
    head: { ref: pr.head?.ref, sha: pr.head?.sha },
    base: { ref: pr.base?.ref, sha: pr.base?.sha },
    merge_commit_sha: pr.merge_commit_sha ?? null,
    created_at: pr.created_at,
    updated_at: pr.updated_at,
    merged_at: pr.merged_at ?? null
  };
}

function nextLink(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (match?.[2] === "next") return match[1];
  }
  return null;
}

export function createGitHubReadAdapter({ fetchImpl = globalThis.fetch, token, apiOrigin = API_ORIGIN } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl is required");
  const origin = new URL(apiOrigin).origin;

  async function get(pathOrUrl) {
    const url = new URL(pathOrUrl, origin);
    if (url.origin !== origin || !url.pathname.startsWith("/repos/")) {
      throw new Error("GitHub adapter rejected a URL outside the configured repository API");
    }
    const headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetchImpl(url, { method: "GET", headers });
    if (!response.ok) {
      const error = new Error(`GitHub read failed: HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return { data: await response.json(), next: nextLink(response.headers?.get?.("link")) };
  }

  async function listAll(path, { maxPages = 10 } = {}) {
    if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100) {
      throw new RangeError("maxPages must be between 1 and 100");
    }
    let url = path;
    const items = [];
    for (let page = 0; url && page < maxPages; page += 1) {
      const result = await get(url);
      if (!Array.isArray(result.data)) throw new TypeError("Expected a GitHub collection response");
      items.push(...result.data);
      url = result.next;
    }
    if (url) throw new Error("GitHub pagination limit reached; result is incomplete");
    return items;
  }

  return Object.freeze({
    async getRepository(repositoryFullName) {
      const repo = assertRepoFullName(repositoryFullName);
      const { data } = await get(`/repos/${repo}`);
      return {
        full_name: data.full_name,
        default_branch: data.default_branch,
        visibility: data.visibility,
        archived: Boolean(data.archived),
        permissions: data.permissions ?? null
      };
    },
    async getIssue(repositoryFullName, issueNumber) {
      const repo = assertRepoFullName(repositoryFullName);
      if (!Number.isInteger(issueNumber) || issueNumber < 1) throw new TypeError("issueNumber must be a positive integer");
      const { data } = await get(`/repos/${repo}/issues/${issueNumber}`);
      return normalizeIssue(data);
    },
    async listIssues(repositoryFullName, { state = "open", maxPages = 10 } = {}) {
      const repo = assertRepoFullName(repositoryFullName);
      if (!["open", "closed", "all"].includes(state)) throw new TypeError("Invalid issue state");
      const items = await listAll(`/repos/${repo}/issues?state=${state}&per_page=100`, { maxPages });
      return items.filter((item) => !item.pull_request).map(normalizeIssue);
    },
    async listPullRequests(repositoryFullName, { state = "open", maxPages = 10 } = {}) {
      const repo = assertRepoFullName(repositoryFullName);
      if (!["open", "closed", "all"].includes(state)) throw new TypeError("Invalid pull request state");
      const items = await listAll(`/repos/${repo}/pulls?state=${state}&per_page=100`, { maxPages });
      return items.map(normalizePullRequest);
    },
    async getActorPermission(repositoryFullName, username) {
      const repo = assertRepoFullName(repositoryFullName);
      if (typeof username !== "string" || !username.trim()) throw new TypeError("username is required");
      const { data } = await get(`/repos/${repo}/collaborators/${encodeURIComponent(username)}/permission`);
      return { username, permission: data.permission, role_name: data.role_name ?? null };
    },
    async getPullRequestChecks(repositoryFullName, ref) {
      const repo = assertRepoFullName(repositoryFullName);
      if (typeof ref !== "string" || !/^[a-f0-9]{7,64}$/i.test(ref)) throw new TypeError("ref must be a commit SHA");
      const { data } = await get(`/repos/${repo}/commits/${ref}/check-runs?per_page=100`);
      return (data.check_runs ?? []).map((run) => ({
        name: run.name,
        status: run.status,
        conclusion: run.conclusion ?? null,
        url: run.html_url ?? null,
        started_at: run.started_at ?? null,
        completed_at: run.completed_at ?? null
      }));
    }
  });
}
