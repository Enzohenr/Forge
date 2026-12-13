import { createGitHubActionsExecutionController } from "../github/execution-host.mjs";
import { createForgeHostService } from "./http-service.mjs";

/** Compose Forge's local host. Runtime and Actions dispatch are forced off. */
export async function createForgeHost({
  loadConfig, configPath = ".forge/config.yml", tokenProvider, hostToken,
  repository, workflowId, ref = "main", store,
  storePath = ".forge/runtime/executions.json",
  fetch: fetchImpl = globalThis.fetch, apiBaseUrl = "https://api.github.com",
  host = "127.0.0.1", port = 0, clock
} = {}) {
  if (typeof loadConfig !== "function") throw new TypeError("forge_bootstrap_config_loader_required");
  if (typeof tokenProvider !== "function") throw new TypeError("forge_bootstrap_github_token_provider_required");
  if (typeof hostToken !== "string" || hostToken.length < 32) throw new TypeError("forge_bootstrap_host_token_must_be_at_least_32_characters");
  if (typeof repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw new TypeError("forge_bootstrap_repository_invalid");
  if (typeof workflowId !== "string" || !workflowId.trim()) throw new TypeError("forge_bootstrap_workflow_id_required");

  const config = await loadConfig({ path: configPath });
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new TypeError("forge_bootstrap_config_invalid");
  if (config.execution?.mode !== "github_actions" || config.execution?.adapters?.github_actions?.enabled !== true) {
    throw new Error("forge_bootstrap_github_actions_adapter_not_enabled");
  }

  const controller = createGitHubActionsExecutionController({
    config, runtimeEnabled: false, dispatchEnabled: false, tokenProvider, store, storePath,
    repository, workflowId, ref, fetch: fetchImpl, apiBaseUrl, clock
  });
  const service = createForgeHostService({ controller, token: hostToken, host, port });
  let started = false;
  return Object.freeze({
    config,
    async start() {
      if (started) throw new Error("forge_bootstrap_already_started");
      const address = await service.start();
      started = true;
      return address;
    },
    async stop() {
      if (!started) return;
      await service.stop();
      started = false;
    }
  });
}
