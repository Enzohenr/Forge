/**
 * Pure project-management projection rules.
 * A host adapter is responsible for fetching and mutating remote project data.
 */
export function mapLabelsToFields(labels = [], taxonomy = {}) {
  const mapped = {};
  for (const label of labels) {
    const key = String(typeof label === "string" ? label : label?.name ?? "").trim().toLowerCase();
    const mapping = taxonomy[key];
    if (mapping && typeof mapping.field === "string") mapped[mapping.field] = mapping.value;
  }
  return mapped;
}

export function resolveProjectStatus({
  issueState,
  labels = [],
  currentStatus = null,
  isNew = false,
  blockedLabel = "status:blocked",
  statuses = { todo: "Todo", blocked: "Blocked", done: "Done" },
} = {}) {
  if (String(issueState).toLowerCase() === "closed") return statuses.done;
  const normalized = labels.map((label) => String(typeof label === "string" ? label : label?.name ?? "").toLowerCase());
  if (normalized.includes(blockedLabel.toLowerCase())) return statuses.blocked;
  if (isNew || !currentStatus || currentStatus === statuses.done || currentStatus === statuses.blocked) return statuses.todo;
  return currentStatus;
}

export function normalizeProjectItems({ items = [], repositoryFullName } = {}) {
  return items
    .filter((item) => item.content?.repository?.nameWithOwner === repositoryFullName)
    .map((item) => {
      const fields = {};
      for (const value of item.fieldValues ?? []) {
        const name = value.field?.name;
        if (name) fields[name] = value.name ?? value.text ?? value.date ?? null;
      }
      const content = item.content;
      return {
        number: content.number ?? null,
        type: content.type ?? content.__typename ?? null,
        title: content.title ?? "",
        url: content.url ?? null,
        state: content.state ?? null,
        labels: (content.labels ?? []).map((label) => typeof label === "string" ? label : label.name),
        fields,
      };
    })
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

export function buildProjectSnapshot({ repository, project, items = [], generatedAt = new Date().toISOString(), limitations = [] } = {}) {
  return {
    generatedAt,
    repository,
    project: {
      title: project?.title ?? "",
      url: project?.url ?? null,
      number: project?.number ?? null,
    },
    itemCount: items.length,
    items,
    limitations: [...limitations],
  };
}
