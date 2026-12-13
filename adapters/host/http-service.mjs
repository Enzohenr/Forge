import { createServer } from "node:http";
import { isIP } from "node:net";
import { timingSafeEqual } from "node:crypto";

const SAFE_ID = /^[A-Za-z0-9._-]{1,100}$/;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "::1"]);

function json(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(body);
}

function authorized(request, token) {
  const header = request.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function readJson(request, maxBodyBytes) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    const error = new Error("content_type_invalid");
    error.statusCode = 415;
    throw error;
  }
  const declared = Number(request.headers["content-length"] ?? 0);
  if (declared > maxBodyBytes) {
    const error = new Error("request_body_too_large");
    error.statusCode = 413;
    throw error;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      const error = new Error("request_body_too_large");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    const error = new Error("request_json_invalid");
    error.statusCode = 400;
    throw error;
  }
}

/**
 * Creates a loopback-only HTTP API around an already configured Forge controller.
 * The service never enables runtime or dispatch; those remain controller/adapter policy.
 */
export function createForgeHostService({
  controller, token, host = "127.0.0.1", port = 0,
  maxBodyBytes = 16_384, requestTimeoutMs = 10_000, headersTimeoutMs = 5_000
} = {}) {
  if (!controller || typeof controller.start !== "function" ||
      typeof controller.getStatus !== "function" ||
      typeof controller.cancel !== "function" ||
      typeof controller.collectResult !== "function") {
    throw new TypeError("forge_host_controller_invalid");
  }
  if (typeof token !== "string" || token.length < 32) {
    throw new TypeError("forge_host_token_must_be_at_least_32_characters");
  }
  if (!LOOPBACK_HOSTS.has(host) || isIP(host) === 0) {
    throw new TypeError("forge_host_must_bind_to_loopback");
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535 ||
      !Number.isInteger(maxBodyBytes) || maxBodyBytes < 1 || maxBodyBytes > 1_048_576) {
    throw new TypeError("forge_host_limits_invalid");
  }

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (request.method === "GET" && url.pathname === "/health") {
        return json(response, 200, { status: "ok", service: "forge-host" });
      }
      if (!authorized(request, token)) {
        return json(response, 401, { status: "unauthorized" });
      }

      if (request.method === "POST" && url.pathname === "/v1/executions") {
        const payload = await readJson(request, maxBodyBytes);
        const result = await controller.start({ request: payload.request });
        return json(response, result.status === "blocked" ? 409 : 202, result);
      }

      const match = url.pathname.match(/^\/v1\/executions\/([A-Za-z0-9._-]{1,100})(?:\/(status|cancel|result))?$/);
      if (!match) return json(response, 404, { status: "not_found" });
      const execution_id = match[1];
      const action = match[2] ?? "status";
      if (!SAFE_ID.test(execution_id)) return json(response, 400, { status: "invalid_execution_id" });

      if (action === "status" && request.method === "GET") {
        return json(response, 200, await controller.getStatus({ execution_id }));
      }
      if (action === "cancel" && request.method === "POST") {
        return json(response, 200, await controller.cancel({ execution_id }));
      }
      if (action === "result" && request.method === "POST") {
        return json(response, 200, await controller.collectResult({ execution_id }));
      }
      return json(response, 405, { status: "method_not_allowed" });
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 502;
      const safeError = status < 500 ? error.message : "host_operation_failed";
      return json(response, status, { status: "error", error: safeError });
    }
  });

  server.requestTimeout = requestTimeoutMs;
  server.headersTimeout = headersTimeoutMs;

  let listening = false;
  return Object.freeze({
    async start() {
      if (listening) throw new Error("forge_host_already_started");
      await new Promise((resolve, reject) => {
        const onError = (error) => { server.off("listening", onListening); reject(error); };
        const onListening = () => { server.off("error", onError); resolve(); };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(port, host);
      });
      listening = true;
      const address = server.address();
      return Object.freeze({ host, port: address.port });
    },
    async stop() {
      if (!listening) return;
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      listening = false;
    }
  });
}
