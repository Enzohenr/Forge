# NVIDIA Nemotron integration

## Current stage: API connection check

Forge can verify access to NVIDIA Build without enabling agent execution.

The manual GitHub Actions workflow `Forge Nemotron connection check`:

- Calls NVIDIA's OpenAI-compatible chat completions endpoint.
- Uses the repository Actions secret `NVIDIA_API_KEY`.
- Uses `nvidia/nemotron-3.5-lightning-30b-a3b`, currently listed by NVIDIA as a free API endpoint.
- Sends only a fixed connection challenge; it does not read repository files or Issue content.
- Does not check out the repository, create branches, write files, open pull requests, or run an agent.
- Does not print the API key or response headers.

Endpoint: `https://integrate.api.nvidia.com/v1/chat/completions`

## Configure the secret

In the Forge repository, open **Settings → Secrets and variables → Actions** and create a repository secret named exactly:

`NVIDIA_API_KEY`

Never put the key in workflow inputs, source files, Issues, or logs.

The secret is optional. Without it, every Nemotron workflow skips its main job and shows a notice instead of failing, so a fresh copy of Forge stays green.

## Run the check

1. Open the **Actions** tab.
2. Select **Forge Nemotron connection check**.
3. Select **Run workflow** on the default branch and pick the model to check (Lightning is the default; Ultra is also listed).
4. Inspect the run output.

A successful run reports the model and the fixed challenge string. Nemotron models reason before they answer, so the check allows up to 2048 output tokens; with a very small limit the reply never arrives. When the challenge fails, the run prints the finish reason and the first 200 characters of the reply; when the API refuses, it prints the HTTP status and a short error message (never the key). HTTP 401/403 usually indicates an invalid key or missing access; HTTP 429 indicates a rate or usage limit. Check NVIDIA Build for the current endpoint availability and account limits.

## Execution boundary

This workflow is only a connectivity test. It does not enable Forge Runtime, provider dispatch, workspace creation, agent tool use, repository writes, or autonomous execution.

The next stage must separately implement and test the Nemotron provider adapter and a tightly scoped execution harness. The existing Issue #11 remains limited to test-only changes and must not be expanded implicitly.
