import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const schemaDir = new URL("../schemas/", import.meta.url);
const schemaFiles = readdirSync(schemaDir).filter((file) => file.endsWith(".schema.json"));

test("all schema files are valid JSON Schema documents with unique IDs", () => {
  assert.ok(schemaFiles.length >= 6);
  const ids = new Set();
  for (const file of schemaFiles) {
    const schema = JSON.parse(readFileSync(join(schemaDir.pathname, file), "utf8"));
    assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema", file);
    assert.equal(typeof schema.$id, "string", file);
    assert.equal(schema.type, "object", file);
    assert.ok(Array.isArray(schema.required), file);
    assert.ok(!ids.has(schema.$id), file);
    ids.add(schema.$id);
  }
});
