# Forge Host Bootstrap and CLI

Forge includes a local host CLI for running the loopback HTTP API as a foreground process.

## Install

Requires Node.js 20 or newer. Install the repository dependencies with:

```sh
npm install
```

The host uses:
- `yaml@2.8.1` for YAML 1.2 parsing with duplicate-key rejection.
- `ajv@8.17.1` with the JSON Schema 2020-12 implementation.

## Configure

Copy `.forge/config.example.yml` to `.forge/config.yml` and adapt it. Keep agent providers disabled. The host requires these environment variables:

- `FORGE_GITHUB_TOKEN`: GitHub token used only for Actions API access.
- `FORGE_HOST_TOKEN`: local API bearer token with at least 32 characters.

Do not put credentials in command-line arguments or configuration files.

## Start

```sh
node bin/forge.mjs host start \
  --repository owner/repository \
  --workflow execution-preflight.yml \
  --config .forge/config.yml \
  --host 127.0.0.1 \
  --port 8787
```

The process remains in the foreground. Stop it with Ctrl+C or SIGTERM; shutdown closes the HTTP server cleanly. `--host` accepts only `127.0.0.1` or `::1`. Repository and workflow are explicit CLI inputs and are not silently inferred. The workflow value must be the filename (for example, `execution-preflight.yml`), matching the GitHub Actions REST API identifier.

## Local API

- `GET /health` — public health check.
- `POST /v1/executions` — request start (currently blocked by the disabled runtime gate).
- `GET /v1/executions/:id/status`
- `POST /v1/executions/:id/cancel`
- `POST /v1/executions/:id/result`

All endpoints except health require the bearer token.

## Safety invariants

- Bootstrap hardcodes `runtimeEnabled: false` and `dispatchEnabled: false`.
- The CLI exposes no flags or environment overrides for those gates.
- Host binding is loopback-only.
- GitHub token and local API token are separate and never logged.
- No provider SDK, agent process, shell execution, workspace provisioning, or repository write path is started.

This CLI makes the local API executable; it does not activate agent execution or dispatch GitHub Actions. A successful health check is not an end-to-end execution test.
