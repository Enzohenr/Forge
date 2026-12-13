# Forge Host Service

`adapters/host/http-service.mjs` exposes an already composed execution controller through a small Node.js HTTP API.

## Security defaults

- Binds only to `127.0.0.1` (or explicitly to IPv6 loopback `::1`); non-loopback interfaces are rejected.
- Requires a bearer token of at least 32 characters for every API route. Supply it from the host process's secret manager or environment; Forge does not read or persist it.
- Exposes only JSON responses with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- Bounds request bodies (16 KiB default, 1 MiB maximum) and HTTP request/header timeouts.
- Does not enable CORS, accept arbitrary URLs, invoke shell commands, execute providers, or modify repositories.
- The public health endpoint returns only service liveness.

## Routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness |
| POST | `/v1/executions` | Forward a request to Controller.start |
| GET | `/v1/executions/:id/status` | Query execution state |
| POST | `/v1/executions/:id/cancel` | Request cancellation |
| POST | `/v1/executions/:id/result` | Collect a completed result |

All routes except health require `Authorization: Bearer <token>`. Start requests use JSON `{"request": {...}}`. The Controller remains authoritative: its host and project runtime gates must both be enabled before start can be accepted. The GitHub Actions adapter independently keeps dispatch disabled unless explicitly constructed otherwise.

## Composition

The caller constructs the GitHub Actions execution controller using explicit configuration, token provider, repository and workflow ID, then injects it into `createForgeHostService`. The caller owns process lifecycle and secret provisioning. The service does not create a controller, load project configuration, read environment variables, or start itself on import.

This is a local integration API, not a production multi-user service. The JSON execution store is single-process only. Do not expose the service to a network or reverse proxy without a separately reviewed authentication, authorization, rate-limiting, TLS and deployment design.

## Current safety state

The service does not change the default `runtimeEnabled: false` or `dispatchEnabled: false` settings. It does not grant permission to run agents or user code. A successful health check proves only that the HTTP process is listening.
