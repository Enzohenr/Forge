import process from "node:process";
import { previewExecutionRequest } from "../core/policies/execution-request-preview.mjs";

try {
  if (process.argv.length !== 2) throw new Error("unexpected_arguments");
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 65536) throw new Error("input_too_large");
    chunks.push(chunk);
  }
  const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  process.stdout.write(JSON.stringify(previewExecutionRequest(payload), null, 2) + "\n");
} catch {
  process.stderr.write("Provide JSON with issue and config on stdin (maximum 64 KiB).\n");
  process.exitCode = 1;
}
