import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { decodeGitHubExecutionArtifact } from "../adapters/github/artifact-decoder.mjs";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipSingle(name, source) {
  const filename = Buffer.from(name);
  const data = Buffer.from(source);
  const compressed = deflateRawSync(data);
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(filename.length, 26);
  const localRecord = Buffer.concat([local, filename, compressed]);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(filename.length, 28);
  const centralRecord = Buffer.concat([central, filename]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralRecord.length, 12);
  end.writeUInt32LE(localRecord.length, 16);
  return Buffer.concat([localRecord, centralRecord, end]);
}

test("decodes the normalized Forge result from a bounded ZIP archive", async () => {
  const expected = { execution_id: "preflight-001", task_id: "task-001", status: "blocked" };
  const archive = zipSingle("forge-result.json", JSON.stringify(expected));
  assert.deepEqual(await decodeGitHubExecutionArtifact({
    ok: true, async arrayBuffer() { return archive; }
  }), expected);
});

test("rejects unexpected ZIP entry names and invalid responses", async () => {
  const archive = zipSingle("../forge-result.json", "{}");
  await assert.rejects(() => decodeGitHubExecutionArtifact({
    ok: true, async arrayBuffer() { return archive; }
  }), /github_artifact_zip_entry_rejected/);
  await assert.rejects(() => decodeGitHubExecutionArtifact({ ok: false }), /github_artifact_response_invalid/);
});

test("rejects corrupted ZIP payloads", async () => {
  const archive = zipSingle("forge-result.json", "{}");
  archive[0] ^= 0xff;
  await assert.rejects(() => decodeGitHubExecutionArtifact({
    ok: true, async arrayBuffer() { return archive; }
  }), /github_artifact_zip_local_header_invalid/);
});
