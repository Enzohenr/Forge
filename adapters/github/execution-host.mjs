import { createExecutionAdapterRegistry } from "../execution/contract.mjs";
import { createExecutionController } from "../../core/runtime/execution-controller.mjs";
import { createGitHubActionsExecutionAdapter } from "./actions-execution.mjs";
import { decodeGitHubExecutionArtifact } from "./artifact-decoder.mjs";
import { createGitHubActionsRestClient } from "./rest-client.mjs";
import { createJsonExecutionStore } from "../storage/json-execution-store.mjs";

/**
 * Compose a GitHub Actions adapter and the provider-neutral execution controller.
 * Runtime and dispatch are independently disabled unless explicitly enabled.
 */
export function createGitHubActionsExecutionController({
  config, runtimeEnabled = false, dispatchEnabled = false,
  tokenProvider, store, storePath = ".forge/runtime/executions.json",
  repository, workflowId, ref = "main",
  fetch: fetchImpl = globalThis.fetch, apiBaseUrl = "https://api.github.com", clock
} = {}) {
  const github = createGitHubActionsRestClient({
    tokenProvider, fetch: fetchImpl, apiBaseUrl,
    decodeArtifact: decodeGitHubExecutionArtifact
  });
  const executionStore = store ?? createJsonExecutionStore({ filePath: storePath });
  const adapter = createGitHubActionsExecutionAdapter({
    github, store: executionStore, repository, workflowId, ref, dispatchEnabled, clock
  });
  const registry = createExecutionAdapterRegistry({ github_actions: adapter });
  return createExecutionController({ config, registry, runtimeEnabled });
}

/** Adapter-only composition retained for hosts that manage their own controller. */
export function createGitHubActionsExecutionHost({
  tokenProvider, store, storePath = ".forge/runtime/executions.json",
  repository, workflowId, ref = "main", dispatchEnabled = false,
  fetch: fetchImpl = globalThis.fetch, apiBaseUrl = "https://api.github.com", clock
} = {}) {
  const github = createGitHubActionsRestClient({
    tokenProvider, fetch: fetchImpl, apiBaseUrl,
    decodeArtifact: decodeGitHubExecutionArtifact
  });
  const executionStore = store ?? createJsonExecutionStore({ filePath: storePath });
  return createGitHubActionsExecutionAdapter({
    github, store: executionStore, repository, workflowId, ref, dispatchEnabled, clock
  });
}
