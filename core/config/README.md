# Configuration loading

`load-config.mjs` deliberately does not bundle a YAML parser or JSON Schema implementation. The host injects both dependencies:

- `parseYaml(source)`: parse YAML using a safe parser configuration.
- `validateSchema(schema, config)`: validate against JSON Schema 2020-12 and return `true`, `false`, or an object containing an `errors` array.
- `schema`: the loaded Forge configuration schema.
- `profileIds`: optional inventory of available profile IDs for cross-reference validation.

After parsing and schema validation, Forge checks references between model definitions, providers, allowed models, profile IDs and default budgets. A disabled provider is valid configuration but cannot be selected for execution by the policy/runtime gate.

The loader does not execute commands, resolve secrets, mutate files, or activate integrations.
