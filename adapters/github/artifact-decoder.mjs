import { inflateRawSync } from "node:zlib";

const MAX_ARCHIVE_BYTES = 1024 * 1024;
const MAX_RESULT_BYTES = 256 * 1024;
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function findEndRecord(zip) {
  const minimum = Math.max(0, zip.length - 65_557);
  for (let offset = zip.length - 22; offset >= minimum; offset--) {
    if (zip.readUInt32LE(offset) === EOCD_SIGNATURE) {
      const commentLength = zip.readUInt16LE(offset + 20);
      if (offset + 22 + commentLength === zip.length) return offset;
    }
  }
  throw new Error("github_artifact_zip_end_record_invalid");
}

/** Decode the single normalized result emitted by Forge's artifact workflow. */
export async function decodeGitHubExecutionArtifact(response) {
  if (!response || response.ok !== true || typeof response.arrayBuffer !== "function") {
    throw new TypeError("github_artifact_response_invalid");
  }
  const zip = Buffer.from(await response.arrayBuffer());
  if (zip.length < 22 || zip.length > MAX_ARCHIVE_BYTES) {
    throw new Error("github_artifact_archive_size_invalid");
  }

  const end = findEndRecord(zip);
  const disk = zip.readUInt16LE(end + 4);
  const centralDisk = zip.readUInt16LE(end + 6);
  const entriesOnDisk = zip.readUInt16LE(end + 8);
  const entries = zip.readUInt16LE(end + 10);
  const centralSize = zip.readUInt32LE(end + 12);
  const centralOffset = zip.readUInt32LE(end + 16);
  if (disk !== 0 || centralDisk !== 0 || entries !== 1 || entriesOnDisk !== 1 ||
      centralOffset + centralSize > end) {
    throw new Error("github_artifact_zip_structure_invalid");
  }

  if (zip.readUInt32LE(centralOffset) !== CENTRAL_SIGNATURE) {
    throw new Error("github_artifact_zip_entry_invalid");
  }
  const flags = zip.readUInt16LE(centralOffset + 8);
  const method = zip.readUInt16LE(centralOffset + 10);
  const expectedCrc = zip.readUInt32LE(centralOffset + 16);
  const compressedSize = zip.readUInt32LE(centralOffset + 20);
  const uncompressedSize = zip.readUInt32LE(centralOffset + 24);
  const nameLength = zip.readUInt16LE(centralOffset + 28);
  const extraLength = zip.readUInt16LE(centralOffset + 30);
  const commentLength = zip.readUInt16LE(centralOffset + 32);
  const localOffset = zip.readUInt32LE(centralOffset + 42);
  const nameEnd = centralOffset + 46 + nameLength;
  if (nameEnd + extraLength + commentLength !== centralOffset + centralSize ||
      nameLength === 0 || nameEnd > zip.length) {
    throw new Error("github_artifact_zip_entry_invalid");
  }
  const filename = zip.toString("utf8", centralOffset + 46, nameEnd);
  if (filename !== "forge-result.json" || (flags & 1) !== 0 ||
      ![0, 8].includes(method) || compressedSize > MAX_ARCHIVE_BYTES ||
      uncompressedSize > MAX_RESULT_BYTES) {
    throw new Error("github_artifact_zip_entry_rejected");
  }

  if (localOffset + 30 > zip.length || zip.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
    throw new Error("github_artifact_zip_local_header_invalid");
  }
  const localNameLength = zip.readUInt16LE(localOffset + 26);
  const localExtraLength = zip.readUInt16LE(localOffset + 28);
  const dataStart = localOffset + 30 + localNameLength + localExtraLength;
  const dataEnd = dataStart + compressedSize;
  if (dataEnd > centralOffset || dataStart < localOffset + 30 ||
      zip.toString("utf8", localOffset + 30, localOffset + 30 + localNameLength) !== filename) {
    throw new Error("github_artifact_zip_data_bounds_invalid");
  }

  let output;
  try {
    const compressed = zip.subarray(dataStart, dataEnd);
    output = method === 0
      ? Buffer.from(compressed)
      : inflateRawSync(compressed, { maxOutputLength: MAX_RESULT_BYTES });
  } catch {
    throw new Error("github_artifact_zip_decompression_failed");
  }
  if (output.length !== uncompressedSize || crc32(output) !== expectedCrc) {
    throw new Error("github_artifact_zip_integrity_check_failed");
  }
  try {
    const result = JSON.parse(output.toString("utf8"));
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new Error("invalid_result_shape");
    }
    return result;
  } catch {
    throw new Error("github_artifact_result_json_invalid");
  }
}
