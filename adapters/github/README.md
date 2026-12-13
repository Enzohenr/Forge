# GitHub adapters

## Actions execution adapter

`actions-execution.mjs` implements the asynchronous Forge execution lifecycle over an injected GitHub API client and durable state store.

The client contract is:

- `dispatchWorkflow({ owner, repo, workflow_id, ref, inputs })`
- `listWorkflowRuns({ owner, repo, workflow_id, branch, event })`
- `cancelWorkflowRun({ owner, repo, run_id })`
- `getExecutionArtifact({ owner, repo, run_id, artifact_name })`

The durable store must implement `get(key)` and `set(key, value)`. A process-local Map is insufficient for production because dispatch idempotency and execution correlation must survive restarts.

## REST client

`rest-client.mjs` implements the GitHub API calls with injected `fetch` and `tokenProvider` dependencies. The token is resolved lazily, is never returned, and is not included in error messages. The client does not read environment variables or persist credentials.

Artifact ZIP decoding is injected through `decodeArtifact(response, metadata)`; Forge does not add a ZIP dependency to Core. The decoder must return the parsed JSON object from the expected artifact file. The execution adapter performs the final result-shape and execution-ID validation.

The caller must provision a token with only the permissions required by the chosen operations. Dispatch requires Actions write access; run and artifact inspection/cancellation require the corresponding Actions read/write permissions. No token is created, stored, or granted by this module.

## Preflight workflow

`.github/workflows/execution-preflight.yml` is a deliberately limited workflow-dispatch target.

- Inputs are restricted to `forge_execution_id` and `forge_task_id`.
- The run name is exactly `Forge execution: <execution_id>` for deterministic correlation.
- It uses a GitHub-hosted runner, a short timeout and an empty GITHUB_TOKEN permission set.
- It validates identifiers and creates a normalized result with status `blocked`.
- It uploads `forge-result-<execution_id>` for artifact-retrieval testing.
- It does not check out the repository, execute project code, call a provider, access secrets, or write to the repository.
- It is not dispatched automatically by CI. A human would have to invoke it manually through GitHub Actions.

## Safety and current scope

- The execution adapter's dispatch remains disabled unless constructed with `dispatchEnabled: true`.
- Each adapter request must include explicit human authorization and safe execution/task identifiers.
- Only the execution and task identifiers are sent as workflow inputs; prompts, credentials, and arbitrary commands are not.
- The adapter persists a dispatch record before calling GitHub. An uncertain dispatch response is marked `dispatch_unknown` and is not retried automatically, preventing duplicate work.
- Run correlation requires an exact run display title, branch, and creation time. Ambiguous matches fail closed.
- The REST client has no default token source and no built-in ZIP decoder.
- The preflight workflow tests the GitHub Actions lifecycle only; it is not an agent runtime or a security-isolation test.
- No agent execution is enabled.
