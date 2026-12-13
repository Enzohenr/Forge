import test from "node:test";
import assert from "node:assert/strict";
import { mapLabelsToFields, resolveProjectStatus, normalizeProjectItems, buildProjectSnapshot } from "../core/policies/project-sync.mjs";

const taxonomy = {
  "workstream:backend": { field: "Workstream", value: "backend" },
  "type:audit": { field: "Type", value: "audit" },
  "priority:p1": { field: "Priority", value: "P1" },
};

test("maps configured labels without embedding project taxonomy", () => {
  assert.deepEqual(mapLabelsToFields(["WORKSTREAM:BACKEND", { name: "type:audit" }, "priority:p1"], taxonomy), {
    Workstream: "backend", Type: "audit", Priority: "P1",
  });
});

test("preserves manual status but normalizes closed, blocked, reopened and new work", () => {
  assert.equal(resolveProjectStatus({ issueState: "closed" }), "Done");
  assert.equal(resolveProjectStatus({ issueState: "open", labels: ["status:blocked"] }), "Blocked");
  assert.equal(resolveProjectStatus({ issueState: "open", currentStatus: "Blocked" }), "Todo");
  assert.equal(resolveProjectStatus({ issueState: "open", currentStatus: "Done" }), "Todo");
  assert.equal(resolveProjectStatus({ issueState: "open", currentStatus: "In Progress" }), "In Progress");
  assert.equal(resolveProjectStatus({ issueState: "open", isNew: true }), "Todo");
});

test("normalizes only items from the configured repository and sorts by number", () => {
  const result = normalizeProjectItems({
    repositoryFullName: "owner/repo",
    items: [
      { content: { repository: { nameWithOwner: "other/repo" }, number: 4 } },
      { content: { repository: { nameWithOwner: "owner/repo" }, number: 9, __typename: "Issue", title: "Later", labels: [{ name: "bug" }] }, fieldValues: [{ field: { name: "Status" }, name: "Todo" }] },
      { content: { repository: { nameWithOwner: "owner/repo" }, number: 2, __typename: "PullRequest", title: "Earlier", labels: [] }, fieldValues: [{ field: { name: "Branch" }, text: "feature/x" }] },
    ],
  });
  assert.deepEqual(result.map((item) => item.number), [2, 9]);
  assert.equal(result[0].fields.Branch, "feature/x");
  assert.equal(result[1].fields.Status, "Todo");
});

test("builds a deterministic snapshot envelope when timestamp is supplied", () => {
  const snapshot = buildProjectSnapshot({
    repository: "owner/repo",
    project: { title: "Roadmap", url: "https://example.test", number: 3 },
    items: [{ number: 1 }],
    generatedAt: "2026-12-12T00:00:00Z",
    limitations: ["pagination not enabled"],
  });
  assert.equal(snapshot.generatedAt, "2026-12-12T00:00:00Z");
  assert.equal(snapshot.itemCount, 1);
  assert.deepEqual(snapshot.limitations, ["pagination not enabled"]);
});
