# Configuración y políticas del Core

## Archivos

- Ejemplo de proyecto: .forge/config.example.yml
- Esquema de configuración: schemas/forge-config.schema.json
- Contratos: schemas/task.schema.json, schemas/agent-profile.schema.json, schemas/execution-request.schema.json, schemas/execution-result.schema.json y schemas/audit-finding.schema.json
- Selector de ejecución: core/policies/execution-selection.mjs
- Políticas de dependencias: core/policies/dependencies.mjs
- Proyección de Projects: core/policies/project-sync.mjs
- Retención de ramas: core/policies/branch-cleanup.mjs
- Resultado de ejecución: core/policies/execution-outcome.mjs
- Cargador de configuración: core/config/load-config.mjs (parser YAML y validador JSON Schema inyectados por el host)
- Adaptador GitHub GET-only: adapters/github/read-only.mjs
- Contrato de proveedor: adapters/providers/contract.mjs
- Pruebas: tests/

El archivo de ejemplo mantiene los proveedores deshabilitados. No es una configuración lista para ejecutar agentes.

## Configuración de ejecución

El selector recibe un objeto de configuración ya validado y una lista de etiquetas normalizadas por el adaptador del gestor de trabajo.

El selector:
1. Bloquea tareas con etiquetas de bloqueo.
2. Resuelve el tipo y workstream.
3. Selecciona el perfil de auditoría para tareas del tipo configurado como audit.
4. Resuelve proveedor y modelo desde el mapa declarativo.
5. Comprueba que el proveedor está habilitado y el modelo está permitido.
6. Resuelve el presupuesto para el tamaño de tarea.
7. Devuelve una selección o una razón explícita de bloqueo.

No consulta APIs, no lee secretos, no inicia procesos y no lanza agentes.

## Proyección de gestión y mantenimiento

El módulo project-sync extrae el mapeo declarativo de etiquetas a campos, la normalización de estados y la generación de una proyección estructurada. El adaptador de host debe consultar los elementos y campos, aplicar mutaciones y controlar paginación/concurrencia. La proyección es una vista derivada, no una segunda fuente de verdad.

El módulo execution-outcome normaliza eventos de proveedor para detectar fallas que terminaron antes de realizar trabajo sustantivo. El adaptador debe convertir las métricas nativas del proveedor al contrato mínimo; el Core no interpreta logs ni llama APIs.

El módulo branch-cleanup solo decide si existe evidencia suficiente para considerar una rama candidata a eliminación. No borra ramas. Un adaptador debe volver a consultar permisos, protección, PR y commits inmediatamente antes de borrar. La integración debe ser opt-in y ofrecer dry-run; ante incertidumbre, conservar la rama.

## Políticas de dependencias

El módulo de dependencias recibe datos normalizados por un adaptador. La verificación de que una tarea dependiente realmente se completó corresponde al adaptador, que debe aportar completion_verified.

La política distingue:
- Dependencia abierta.
- Dependencia cerrada como no planificada.
- Dependencia cerrada sin evidencia suficiente.
- Dependencias satisfechas.
- Autorización de ejecución anterior o posterior al período de espera.
- Evento de liberación automático frente a barrido manual.
- Estado de CI exitoso, fallido o desconocido.

El despacho solo se permite cuando hay solicitud explícita, autorización, evento adecuado, autorización posterior al inicio de espera y CI exitosa cuando la política la exige.

## Cargador de configuración

El cargador lee el archivo de configuración, delega el parseo YAML y la validación JSON Schema a implementaciones proporcionadas por el host, y después comprueba referencias cruzadas entre proveedor/modelo, perfiles y presupuestos. Esta inyección evita fijar una dependencia YAML o un validador concreto dentro del Core. El host debe usar un parser YAML seguro, sin construcción de objetos arbitrarios, y un validador compatible con JSON Schema 2020-12.

La validación de perfiles locales es completa solo cuando el host entrega `profileIds`; sin ese inventario, el cargador no puede verificar la existencia física de los archivos.

## Adaptador GitHub de solo lectura

`adapters/github/read-only.mjs` implementa GET-only y normaliza repositorio, Issues, PR, permisos de colaborador y checks. Acepta un cliente fetch inyectado para pruebas. Rechaza destinos fuera del origen API configurado, valida identificadores, y falla si la paginación excede el límite en lugar de devolver silenciosamente una colección incompleta. No consulta branch protection ni Rulesets todavía. El token es opcional y solo se usa para autenticación de lectura.

## Contrato de proveedor de agentes

`adapters/providers/contract.mjs` define un registro de adaptadores y una puerta de despacho. Para ejecutar requiere simultáneamente: opt-in del runtime, autorización humana aprobada y estructuralmente válida, proveedor habilitado, modelo permitido, credencial requerida y adaptador disponible. El contrato no inicia procesos ni lee variables de entorno; el host controla el runtime y entrega la credencial al adaptador. Los resultados se normalizan y no reenvían payloads arbitrarios del proveedor.

El contrato no implementa aún un conector de proveedor real, creación de workspace, límites de red/sistema de archivos, timeout forzado ni apertura de PR. No habilitar ejecución productiva basándose únicamente en este contrato.

## Seguridad

- Un proveedor deshabilitado no puede seleccionarse.
- Un modelo no incluido en la lista permitida no puede seleccionarse.
- Una tarea bloqueada no puede seleccionarse.
- El Core no recibe ni almacena credenciales.
- El Core no ejecuta comandos definidos en la configuración.
- Los adaptadores deben aplicar permisos mínimos y volver a verificar la autorización justo antes de una operación con efectos secundarios.

## Validación

Ejecutar:
- npm run check
- npm test

Estas pruebas cubren políticas puras, normalización del adaptador GitHub mediante fetch simulado, referencias de configuración y puertas de despacho de proveedor. No prueban una conexión real con GitHub, proveedores de IA, Projects, Actions ni branch protection.

## Host CLI

El host local dispone de un CLI en `bin/forge.mjs`. Usa `yaml` para parseo YAML 1.2 con rechazo de claves duplicadas y Ajv 2020-12 para validar `schemas/forge-config.schema.json`. Requiere `FORGE_GITHUB_TOKEN` y `FORGE_HOST_TOKEN`; ambos se inyectan en memoria y no se escriben en configuración ni logs. El repositorio y el workflow se indican explícitamente por argumentos. El servidor solo escucha en loopback y se detiene limpiamente con Ctrl+C o SIGTERM. El CLI no ofrece interruptores para habilitar runtime ni despacho de Actions.
