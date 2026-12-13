import Ajv2020 from "ajv/dist/2020.js";
import { parse as parseYaml } from "yaml";

/** Concrete, safe host adapters for YAML 1.2 and JSON Schema 2020-12. */
export function createHostConfigAdapters() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  return Object.freeze({
    parseYaml(source) {
      return parseYaml(source, { version: "1.2", uniqueKeys: true });
    },
    validateSchema(schema, value) {
      const validate = ajv.compile(schema);
      const valid = validate(value);
      return { valid, errors: valid ? [] : (validate.errors ?? []).map((error) => ({
        path: error.instancePath || "/",
        message: `${error.keyword}: ${error.message ?? "schema validation failed"}`
      })) };
    }
  });
}
