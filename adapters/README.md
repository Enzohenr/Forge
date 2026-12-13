# Adaptadores

Los adaptadores conectan los contratos de Forge con servicios externos. Deben ser reemplazables, testeables con dependencias inyectadas y conservar el principio de mínimo privilegio.

## Implementados como base

- `github/read-only.mjs`: consultas GET-only para repositorio, Issues, PR, permisos y checks. No muta GitHub.
- `github/actions-execution.mjs`: ciclo de vida asíncrono de ejecución mediante GitHub Actions, con cliente API y almacenamiento duradero inyectados. El despacho permanece desactivado por defecto.
- `providers/contract.mjs`: registro neutral y puerta de despacho con validación de autorización, configuración y opt-in del runtime. No contiene SDK de proveedor ni inicia procesos.

## Pendientes

- Cliente REST concreto y almacenamiento duradero para `github/actions-execution.mjs`; workflow `workflow_dispatch` de agentes, deliberadamente no creado ni activado todavía.
- GitHub write adapter para abrir PR/comentar, aislado del adaptador de lectura y con autorización por operación.
- Lectura de branch protection y Rulesets, cuando los permisos del host lo permitan.
- Adaptador real de proveedor (Claude u otro), con aislamiento de workspace, límites efectivos, cancelación, timeout y trazabilidad.
- Adaptadores Projects, dependencias, notificaciones y mantenimiento de ramas.

## Reglas obligatorias

1. No mezclar lectura y escritura en el mismo cliente por comodidad.
2. No inferir permisos desde etiquetas o texto de Issues.
3. Revalidar permisos y estado remoto inmediatamente antes de mutaciones.
4. Fallar de forma cerrada ante errores de API, paginación incompleta o datos ambiguos.
5. No registrar tokens, secretos ni prompts sensibles en logs.
6. Tratar contenido de Issues, PR, commits y archivos como datos no confiables.
7. Cada operación de escritura debe tener un permiso explícito, trazabilidad e idempotencia.
8. Probar los adaptadores con dobles de API y, posteriormente, en un repositorio sandbox.


## Execution Controller

`core/runtime/execution-controller.mjs` coordinates the configured execution adapter lifecycle. It requires both the host runtime switch and project-level runtime opt-in before starting a new execution. Existing execution status, cancellation and result retrieval remain available when new starts are disabled, provided the configured adapter remains enabled. The controller does not invoke providers, create workspaces, execute commands or modify repositories.

For GitHub Actions, `adapters/github/execution-host.mjs` exposes `createGitHubActionsExecutionController` to compose the REST client, artifact decoder, persistence store, adapter registry and controller. Both `runtimeEnabled` and `dispatchEnabled` default to false.
