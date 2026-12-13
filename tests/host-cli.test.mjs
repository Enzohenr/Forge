import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { parseHostCliArgs } from "../adapters/host/cli-args.mjs";

test("CLI accepts explicit repository and workflow with safe loopback defaults", () => {
  assert.deepEqual(parseHostCliArgs([
    "host", "start", "--repository", "owner/repo", "--workflow", "execution-preflight.yml"
  ]), {
    config: ".forge/config.yml", host: "127.0.0.1", port: 8787,
    repository: "owner/repo", workflow: "execution-preflight.yml"
  });
});

test("CLI permits an explicit IPv6 loopback and config path", () => {
  const options = parseHostCliArgs([
    "host", "start", "--repository", "owner/repo", "--workflow", "ci.yml",
    "--host", "::1", "--port", "9000", "--config", "config/project.yml"
  ]);
  assert.equal(options.host, "::1");
  assert.equal(options.port, 9000);
  assert.equal(options.config, "config/project.yml");
});

test("CLI rejects public bind addresses, invalid ports, duplicate and unknown options", () => {
  const base = ["host", "start", "--repository", "owner/repo", "--workflow", "ci.yml"];
  assert.throws(() => parseHostCliArgs([...base, "--host", "0.0.0.0"]), /must be 127/);
  assert.throws(() => parseHostCliArgs([...base, "--port", "0"]), /port/);
  assert.throws(() => parseHostCliArgs([...base, "--port", "9000", "--port", "9001"]), /Duplicate/);
  assert.throws(() => parseHostCliArgs([...base, "--unknown", "x"]), /Unknown option/);
  assert.throws(() => parseHostCliArgs(["host", "start", "--repository", "owner/repo", "--workflow", ".github/workflows/ci.yml"]), /workflow YAML filename/);
});

test("CLI exposes help without requiring configuration or credentials", () => {
  assert.deepEqual(parseHostCliArgs(["--help"]), { help: true });
  assert.throws(() => parseHostCliArgs(["host", "start"]), /repository/);
});

test("CLI starts the real host process, serves health and shuts down on SIGTERM", { timeout: 15000 }, async () => {
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    reservation.once("listening", resolve);
    reservation.once("error", reject);
  });
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));

  const child = spawn(process.execPath, [
    "bin/forge.mjs", "host", "start",
    "--repository", "Enzohenr/Forge",
    "--workflow", "execution-preflight.yml",
    "--config", ".forge/config.example.yml",
    "--host", "127.0.0.1",
    "--port", String(port)
  ], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      FORGE_GITHUB_TOKEN: "test-github-token",
      FORGE_HOST_TOKEN: "forge-cli-smoke-test-token-with-32-characters"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });

  try {
    let health = null;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`CLI exited early: ${stderr}`);
      try {
        health = await fetch(`http://127.0.0.1:${port}/health`);
        if (health.ok) break;
      } catch {}
      await delay(100);
    }
    assert.ok(health?.ok, `CLI did not become healthy. stdout=${stdout} stderr=${stderr}`);
    assert.deepEqual(await health.json(), { status: "ok", service: "forge-host" });
    assert.match(stdout, /Agent runtime: disabled \| GitHub Actions dispatch: disabled/);

    const denied = await fetch(`http://127.0.0.1:${port}/v1/executions/test/status`);
    assert.equal(denied.status, 401);

    child.kill("SIGTERM");
    const exit = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CLI did not stop after SIGTERM")), 3000);
      child.once("exit", (code, signal) => {
        clearTimeout(timer);
        resolve({ code, signal });
      });
    });
    assert.equal(exit.code, 0, stderr);
  } finally {
    if (child.exitCode === null) child.kill("SIGKILL");
  }
});
