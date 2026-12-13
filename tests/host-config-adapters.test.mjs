import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHostConfigAdapters } from "../adapters/host/config-adapters.mjs";

const adapters = createHostConfigAdapters();
const schema = JSON.parse(await readFile(new URL("../schemas/forge-config.schema.json", import.meta.url), "utf8"));

test("host YAML parser parses YAML 1.2 and rejects duplicate keys", () => {
  assert.deepEqual(adapters.parseYaml("forge:\n  schema_version: 1\n"), { forge: { schema_version: 1 } });
  assert.throws(() => adapters.parseYaml("forge:\n  schema_version: 1\n  schema_version: 2\n"));
});

test("host schema adapter accepts the repository example configuration", async () => {
  const source = await readFile(new URL("../.forge/config.example.yml", import.meta.url), "utf8");
  const config = adapters.parseYaml(source);
  const result = adapters.validateSchema(schema, config);
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test("host schema adapter returns structured validation errors", () => {
  const result = adapters.validateSchema(schema, { forge: { schema_version: 2 } });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
  assert.equal(typeof result.errors[0].message, "string");
});
