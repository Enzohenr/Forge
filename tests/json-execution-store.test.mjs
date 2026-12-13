import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createJsonExecutionStore } from "../adapters/storage/json-execution-store.mjs";

test("persists execution records atomically and reloads them", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forge-store-"));
  const filePath = join(directory, "state", "executions.json");
  try {
    const store = createJsonExecutionStore({ filePath });
    const record = { execution_id: "exec-1", state: "queued" };
    await store.set("github-actions:exec-1", record);
    record.state = "mutated-outside";
    assert.deepEqual(await store.get("github-actions:exec-1"), {
      execution_id: "exec-1", state: "queued"
    });
    const reopened = createJsonExecutionStore({ filePath });
    assert.equal((await reopened.get("github-actions:exec-1")).state, "queued");
    assert.equal((await readFile(filePath, "utf8")).includes("mutated-outside"), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("serializes concurrent writes without losing records", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forge-store-"));
  try {
    const store = createJsonExecutionStore({ filePath: join(directory, "state.json") });
    await Promise.all(Array.from({ length: 20 }, (_, index) =>
      store.set(`execution:${index}`, { index })
    ));
    const values = await Promise.all(Array.from({ length: 20 }, (_, index) =>
      store.get(`execution:${index}`)
    ));
    assert.equal(values.filter(Boolean).length, 20);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects invalid store configuration and malformed persisted JSON", async () => {
  assert.throws(() => createJsonExecutionStore(), /execution_store_file_path_invalid/);
  const directory = await mkdtemp(join(tmpdir(), "forge-store-"));
  try {
    const filePath = join(directory, "state.json");
    const store = createJsonExecutionStore({ filePath });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(filePath, "{", "utf8");
    await assert.rejects(() => store.get("missing"), /execution_store_json_invalid/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
