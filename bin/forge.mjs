#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createForgeHost } from "../adapters/host/bootstrap.mjs";
import { loadForgeConfig } from "../core/config/load-config.mjs";
import { createHostConfigAdapters } from "../adapters/host/config-adapters.mjs";
import { HOST_CLI_USAGE, parseHostCliArgs } from "../adapters/host/cli-args.mjs";

export async function runForgeCli(argv = process.argv.slice(2), env = process.env) {
  const options = parseHostCliArgs(argv);
  if (options.help) {
    process.stdout.write(HOST_CLI_USAGE);
    return;
  }

  const githubToken = env.FORGE_GITHUB_TOKEN;
  const hostToken = env.FORGE_HOST_TOKEN;
  if (!githubToken) throw new Error("FORGE_GITHUB_TOKEN is required");
  if (typeof hostToken !== "string" || hostToken.length < 32) {
    throw new Error("FORGE_HOST_TOKEN must contain at least 32 characters");
  }

  const { parseYaml, validateSchema } = createHostConfigAdapters();
  const schemaPath = new URL("../schemas/forge-config.schema.json", import.meta.url);
  const schema = JSON.parse(await readFile(schemaPath, "utf8"));
  const app = await createForgeHost({
    loadConfig: ({ path }) => loadForgeConfig({
      path: resolve(path), parseYaml, validateSchema, schema
    }),
    tokenProvider: async () => githubToken,
    hostToken,
    repository: options.repository,
    workflowId: options.workflow,
    configPath: options.config,
    host: options.host,
    port: options.port
  });

  const address = await app.start();
  process.stdout.write(`Forge host listening on http://${address.host}:${address.port}\n`);
  process.stdout.write("Agent runtime: disabled | GitHub Actions dispatch: disabled\n");
  await new Promise((resolveStop, rejectStop) => {
    let stopping = false;
    const shutdown = async () => {
      if (stopping) return;
      stopping = true;
      process.off("SIGINT", shutdown);
      process.off("SIGTERM", shutdown);
      try {
        await app.stop();
        resolveStop();
      } catch (error) {
        rejectStop(error);
      }
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runForgeCli().catch((error) => {
    process.stderr.write(`Forge: ${error.message}\n`);
    process.exitCode = 1;
  });
}
