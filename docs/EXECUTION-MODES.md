# Modalidades de ejecución

Forge mantiene una metodología y políticas comunes, pero permite delegar la ejecución en infraestructuras diferentes.

## Decisión

- **Modo de desarrollo: GitHub Actions.** Es la modalidad objetivo y predeterminada para aprovechar runners, automatización, CI, logs y artefactos administrados por GitHub.
- **Backend propio: extensión futura.** Se reserva una segunda modalidad para ejecutar trabajos en infraestructura controlada por Forge, por ejemplo contenedores endurecidos o microVM. Permanece deshabilitada.

Seleccionar una modalidad no autoriza ejecuciones. Se requieren dos puertas independientes: habilitación del host (runtimeEnabled) y habilitación declarativa del proyecto (execution.runtime_enabled). Ambas permanecen desactivadas por defecto.

## Previsualizar una asignación por etiquetas

En una copia de Forge, `provider:<id>` selecciona un único proveedor configurado. `forge:request` registra por separado una solicitud de ejecución. La solicitud no autoriza, no dispara un workflow y no habilita el runtime. Una selección ambigua o incompatible con el modelo queda bloqueada.

Ejecuta `node bin/forge-preview-request.mjs < solicitud.json`. El JSON contiene `issue` (`number`, `state: "open"`, `labels`) y `config` (la configuración del proyecto como objeto JSON; no incluyas claves ni secretos). Por ejemplo, si `mi-proveedor` está configurado, compara una prueba con `["provider:mi-proveedor"]` y otra con `["provider:mi-proveedor", "forge:request"]`. Solo cambia `requested`; `authorized` y `dispatch` siguen en `false`. Para ejecutar hace falta autorización humana y los controles del host, incluidos los que evitan tomar dos veces la misma tarea.

## Contrato y Controller

`adapters/execution/contract.mjs` define el ciclo de vida asíncrono: `start`, `getStatus`, `cancel` y `collectResult`. `core/runtime/execution-controller.mjs` coordina estas operaciones sin implementar proveedores, workspaces, credenciales ni ejecución de agentes.

El Controller aplica las dos puertas de habilitación al iniciar: `runtimeEnabled` del host y `execution.runtime_enabled` del proyecto. Las consultas de estado, cancelación y recolección de resultados pueden operar sobre ejecuciones existentes aunque el inicio de nuevas ejecuciones esté deshabilitado. La modalidad y el adaptador deben seguir habilitados en la configuración.

`createGitHubActionsExecutionController` compone el REST client, el adaptador Actions, el almacén y el Controller. Mantiene `runtimeEnabled: false` y `dispatchEnabled: false` como valores predeterminados. El host debe proporcionar explícitamente configuración, token provider y workflow ID.

## GitHub Actions

- adapters/github/actions-execution.mjs: despacho autorizado, idempotencia, correlación de runs, cancelación y recolección de resultados.
- adapters/github/rest-client.mjs: cliente REST con token inyectado; no lee variables de entorno ni expone credenciales.
- adapters/github/artifact-decoder.mjs: decodificador ZIP sin dependencia externa. Acepta únicamente forge-result.json, valida límites, estructura, tamaño e integridad CRC antes de parsear JSON.
- adapters/github/execution-host.mjs: composición del cliente REST, decodificador, almacén, adaptador y Controller.
- adapters/storage/json-execution-store.mjs: persistencia JSON atómica para un único proceso/host.

El almacén JSON serializa escrituras dentro del proceso, ofrece una reserva createIfAbsent atómica dentro de esa instancia y reemplaza el archivo mediante rename atómico. No es un almacén distribuido ni coordina múltiples procesos o réplicas. Para despliegues multi-instancia, el host debe inyectar un almacén transaccional compartido que implemente get y set. Solo se persisten metadatos/resultados normalizados; no tokens ni credenciales.

### Preflight

.github/workflows/execution-preflight.yml recibe solo identificadores, los valida y publica forge-result-<execution_id>. El resultado tiene estado blocked de forma intencional: confirma el transporte y el contrato, pero no ejecuta tareas.

El workflow no hace checkout, no ejecuta código del repositorio, no llama proveedores, no usa secretos y no escribe en el repositorio. Tiene permisos vacíos para GITHUB_TOKEN. CI no lo despacha automáticamente.

El host de ejecución mantiene dispatchEnabled: false por defecto. Para despachar debe recibir una autorización humana válida y el host debe habilitar explícitamente el despacho. La habilitación del adaptador no activa el runtime de agentes ni la ejecución de código de usuario.

### Ciclo automatizado de preflight

1. El host crea una solicitud autorizada con IDs de ejecución y tarea.
2. El adaptador persiste la correlación antes de despachar, evitando reintentos ciegos si el resultado HTTP es incierto.
3. El host consulta el estado del workflow y correlaciona por título exacto, rama, workflow y fecha de despacho.
4. Cuando el run termina correctamente, recupera el artefacto exacto del run.
5. El decodificador valida ZIP, CRC y JSON; el adaptador valida ambos IDs y la estructura normalizada.
6. El método waitForResult automatiza el sondeo con intervalo y timeout acotados; al finalizar, recupera y valida el artefacto.
7. El resultado queda persistido junto a la correlación para auditoría.

El workflow debe ser invocado por el host, no por CI. La prueba inicial manual ya confirmó el workflow y el artefacto; la integración automatizada requiere que el host aporte token y almacenamiento. No se habilita el despacho en la configuración por defecto.

## Backend propio

El backend propio implementará el mismo ciclo de vida lógico, pero podrá utilizar el Workspace Manager y un Workspace Backend concreto. El backend mock es exclusivamente para pruebas.

No conectar un backend real ni habilitar esta modalidad hasta completar pruebas de aislamiento, límites efectivos, red, secretos, filesystem, cancelación, timeout, limpieza y recuperación.

## Configuración

El ejemplo del repositorio selecciona GitHub Actions como modalidad objetivo, mantiene el backend nativo deshabilitado y deja execution.runtime_enabled en false. Esto documenta la ruta elegida sin activar despachos ni ejecuciones reales.
