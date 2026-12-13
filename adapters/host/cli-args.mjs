const VALUE_OPTIONS = new Set(["--config", "--repository", "--workflow", "--host", "--port"]);

export function parseHostCliArgs(argv = []) {
  if (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h")) return { help: true };
  if (argv[0] !== "host" || argv[1] !== "start") {
    throw new TypeError("Usage: forge host start [options]");
  }
  const options = {
    config: ".forge/config.yml",
    host: "127.0.0.1",
    port: 8787
  };
  const seen = new Set();
  for (let index = 2; index < argv.length; index += 1) {
    const key = argv[index];
    if (!VALUE_OPTIONS.has(key)) throw new TypeError(`Unknown option: ${key}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new TypeError(`Missing value for ${key}`);
    if (seen.has(key)) throw new TypeError(`Duplicate option: ${key}`);
    seen.add(key);
    options[key.slice(2)] = key === "--port" ? Number(value) : value;
    index += 1;
  }
  if (typeof options.repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(options.repository)) {
    throw new TypeError("--repository must use owner/name format");
  }
  if (typeof options.workflow !== "string" || !/^[A-Za-z0-9_.-]+\.ya?ml$/.test(options.workflow)) {
    throw new TypeError("--workflow must be a workflow YAML filename");
  }
  if (options.host !== "127.0.0.1" && options.host !== "::1") {
    throw new TypeError("--host must be 127.0.0.1 or ::1");
  }
  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    throw new TypeError("--port must be an integer between 1 and 65535");
  }
  return options;
}

export const HOST_CLI_USAGE = `Forge local host

Usage:
  forge host start --repository owner/name --workflow workflow.yml [options]

Options:
  --config PATH       Configuration file (default: .forge/config.yml)
  --repository NAME   GitHub repository in owner/name format
  --workflow FILE     GitHub Actions workflow filename
  --host ADDRESS      Loopback address only (default: 127.0.0.1)
  --port NUMBER       Local port (default: 8787)

Environment:
  FORGE_GITHUB_TOKEN  GitHub token with minimum required Actions read permissions
  FORGE_HOST_TOKEN    Local API bearer token (at least 32 characters)

The host runs in the foreground. Stop it with Ctrl+C or SIGTERM.
Agent runtime and Actions dispatch remain disabled.
`;
