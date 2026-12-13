import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Atomic, single-process persistent store for execution correlation metadata.
 * Use a shared transactional store adapter when the host has multiple instances.
 */
export function createJsonExecutionStore({ filePath, readFileImpl = readFile,
  writeFileImpl = writeFile, renameImpl = rename, mkdirImpl = mkdir } = {}) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new TypeError("execution_store_file_path_invalid");
  }
  let queue = Promise.resolve();
  let sequence = 0;

  async function readAll() {
    try {
      const source = await readFileImpl(filePath, "utf8");
      const parsed = JSON.parse(source);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("execution_store_data_invalid");
      }
      return parsed;
    } catch (error) {
      if (error?.code === "ENOENT") return {};
      if (error?.message === "execution_store_data_invalid") throw error;
      if (error instanceof SyntaxError) throw new Error("execution_store_json_invalid");
      throw error;
    }
  }

  async function writeAll(data) {
    await mkdirImpl(dirname(filePath), { recursive: true });
    const temporary = `${filePath}.${process.pid}.${++sequence}.tmp`;
    try {
      await writeFileImpl(temporary, JSON.stringify(data), { encoding: "utf8", mode: 0o600, flag: "wx" });
      await renameImpl(temporary, filePath);
    } catch (error) {
      throw new Error("execution_store_write_failed", { cause: error });
    }
  }

  function serialize(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  }

  return Object.freeze({
    async get(key) {
      if (typeof key !== "string" || !key) throw new TypeError("execution_store_key_invalid");
      return serialize(async () => {
        const data = await readAll();
        return data[key] === undefined ? null : structuredClone(data[key]);
      });
    },
    async set(key, value) {
      if (typeof key !== "string" || !key || value === undefined) {
        throw new TypeError("execution_store_entry_invalid");
      }
      return serialize(async () => {
        const data = await readAll();
        data[key] = structuredClone(value);
        await writeAll(data);
      });
    },
    async createIfAbsent(key, value) {
      if (typeof key !== "string" || !key || value === undefined) {
        throw new TypeError("execution_store_entry_invalid");
      }
      return serialize(async () => {
        const data = await readAll();
        if (data[key] !== undefined) return { created: false, value: structuredClone(data[key]) };
        data[key] = structuredClone(value);
        await writeAll(data);
        return { created: true, value: structuredClone(value) };
      });
    }
  });
}
