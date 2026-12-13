# Arquitectura objetivo de Forge

- **Estado:** propuesta técnica.
- **Versión:** 0.1 — diseño inicial.
- **Regla:** este documento define límites y contratos; no activa automatizaciones ni concede permisos.

## 1. Objetivo arquitectónico

Forge debe permitir que un repositorio adopte prácticas de desarrollo asistido por agentes de manera progresiva, sin quedar acoplado a:

- Un proveedor de IA o formato de perfil.
- GitHub Projects como sistema de planificación.
- Una taxonomía fija de líneas de trabajo.
- Un lenguaje, runtime, framework o estructura de código.
- Un modelo único de CI o despliegue.

La arquitectura se organiza en cuatro capas:

1. **Core:** principios, políticas y contratos neutrales.
2. **Adaptadores:** integración con proveedores externos.
3. **Plantillas:** archivos de arranque para repositorios consumidores.
4. **Configuración local:** decisiones específicas del proyecto.

El Core no debe contener llamadas a APIs de GitHub, SDKs de proveedores de IA ni comandos de build/test de un proyecto consumidor.

## 2. Principios de diseño

1. **Human-in-command:** una automatización no convierte una recomendación en autorización.
2. **Default deny:** si no se puede verificar una autorización crítica, no se ejecuta una operación con escritura.
3. **Least privilege:** cada job recibe solo los permisos que necesita.
4. **Separation of duties:** desarrollo, auditoría independiente e integración son responsabilidades diferenciadas.
5. **Explicit scope:** cada ejecución está vinculada a una tarea, criterios de aceptación y archivos/áreas autorizados.
6. **Provider neutrality:** los contratos no dependen de marcas, modelos o APIs particulares.
7. **Configuration over forks:** las diferencias de proyecto se resuelven por configuración o perfiles locales, no duplicando el framework.
8. **Pure policy first:** las decisiones de negocio/flujo deben poder probarse sin red ni credenciales.
9. **Traceability:** cada cambio debe poder rastrearse a tarea, ejecución, PR, revisión, validación y decisión.
10. **Safe optionality:** integraciones y automatizaciones con efectos secundarios son opt-in.

## 3. Responsabilidades por capa

### 3.1 Core

Responsable de definir:

- Modelo de tarea.
- Roles y contratos de agente.
- Estados y transiciones del flujo.
- Reglas de autorización abstractas.
- Alcance y límites de ejecución.
- Evidencia y resultados de validación.
- Proceso de revisión e integración.
- Modelo de auditoría y hallazgos.
- Decisiones duraderas.

El Core puede definir interfaces y esquemas, pero no implementar un cliente concreto de GitHub, Claude, OpenAI u otro servicio.

### 3.2 Adaptadores

Un adaptador traduce un contrato del Core a una API o runtime concreto.

| Adaptador | Responsabilidad | Dependencia |
|---|---|---|
| Repository host | Issues, PR, ramas, commits, permisos y checks | GitHub u otro host |
| Work tracker | Estados, labels, campos y dependencias | Issues, Projects u otro gestor |
| Agent runtime | Ejecutar un perfil con proveedor/modelo seleccionado | Proveedor de agentes |
| CI | Ejecutar validaciones y reportar resultados | Actions u otro CI |
| Notifications | Publicar resultados, errores y alertas | Comentarios, chat u otro canal |
| Branch maintenance | Evaluar y eliminar ramas obsoletas | Git/API del host |

Un adaptador debe poder instalarse o retirarse sin cambiar el Core.

### 3.3 Plantillas

Las plantillas proporcionan implementaciones iniciales de contratos:

- Perfiles de coordinador, desarrollador, auditor y QA.
- Workflows de CI.
- Workflows de ejecución de agentes.
- Plantillas de Issues y Pull Requests.
- Archivos de configuración de ejemplo.
- Pruebas de validación de configuración.

Una plantilla no se considera activa hasta que el repositorio consumidor la configura y habilita explícitamente.

### 3.4 Configuración local

Cada proyecto define:

- Nombre e identificador.
- Rama base y estrategia de integración.
- Workstreams y perfiles.
- Proveedores y modelos permitidos.
- Límites de ejecución.
- Reglas de autorización.
- Comandos y entornos de validación.
- Taxonomía de trabajo.
- Integraciones habilitadas.
- Nombres de secretos requeridos.

No guardar credenciales ni valores secretos en el archivo de configuración.

## 4. Contratos mínimos

Los siguientes contratos son conceptuales. Los tipos definitivos y sus esquemas de validación se implementarán en una etapa posterior.

### 4.1 Task

Una tarea debe poder representarse sin depender de GitHub Issue:

- `id`: identificador estable.
- `title`: objetivo breve.
- `description`: contexto y alcance.
- `acceptance_criteria`: condiciones verificables.
- `workstream`: área responsable.
- `work_type`: tipo de trabajo.
- `priority`: prioridad de planificación.
- `dependencies`: tareas relacionadas/bloqueantes.
- `allowed_paths`: rutas permitidas, si aplica.
- `validation_plan`: verificaciones esperadas.
- `authorization`: estado y actor que autorizó la ejecución.

El adaptador del gestor de trabajo traduce Issues u otros elementos a este contrato.

### 4.2 Agent profile

Un perfil describe capacidad y límites, no credenciales:

- `id` y `name`.
- `role`: coordinator, developer, auditor, qa u otro rol registrado.
- `mission`.
- `responsibilities`.
- `allowed_actions`.
- `prohibited_actions`.
- `required_context`.
- `deliverables`.
- `provider_format`: metadato opcional del adaptador.

Los perfiles de dominio permanecen en el repositorio consumidor.

### 4.3 Execution request

Toda ejecución debe resolver:

- Tarea autorizada.
- Perfil seleccionado.
- Proveedor y modelo permitidos.
- Presupuesto/límite.
- Rama base y estrategia de aislamiento.
- Permisos requeridos.
- Secretos disponibles por referencia.
- Validaciones previas y posteriores.

El agente no puede elevar sus propios permisos ni modificar la autorización original.

### 4.4 Execution result

El resultado debe registrar:

- Identificador de ejecución.
- Tarea y perfil.
- Proveedor/modelo.
- Estado: succeeded, failed, cancelled, blocked o incomplete.
- Rama y PR asociados, cuando existan.
- Archivos modificados.
- Pruebas ejecutadas y resultado real.
- Evidencia y artefactos.
- Errores, limitaciones y trabajo pendiente.

No inferir que una ejecución exitosa implica que el cambio fue aprobado o integrado.

### 4.5 Finding

Los hallazgos de auditoría deben conservar:

- Identificador.
- Tipo/clasificación.
- Severidad e impacto.
- Confianza.
- Estado.
- Evidencia verificable.
- Análisis y recomendación.
- Validación requerida.
- Decisión humana y trazabilidad de cambios.

El framework puede ofrecer escalas por defecto, pero cada proyecto puede definir dimensiones adicionales sin perder la distinción entre hecho, riesgo y recomendación.

## 5. Configuración declarativa

Se propone un archivo raíz `.forge/config.yml`. El siguiente ejemplo es ilustrativo y no constituye todavía un esquema validado:

```yaml
forge:
  schema_version: 1
  project:
    id: example-project
    name: Example Project

  repository:
    provider: github
    base_branch: main

  workflow:
    require_human_authorization: true
    require_pull_request: true
    require_independent_review: true
    integration_actor: coordinator

  workstreams:
    - id: backend
      profile: backend-developer
    - id: quality
      profile: qa

  agents:
    profiles_dir: .agents
    providers:
      - id: provider-a
        enabled: false
        models: []

  execution:
    default_budget: medium
    fail_closed_on_permission_error: true
    fail_closed_on_dependency_error: true

  validation:
    commands:
      - id: unit
        command: npm test
      - id: build
        command: npm run build

  integrations:
    github_projects:
      enabled: false
    branch_cleanup:
      enabled: false
```

### Reglas de configuración

- Rechazar claves desconocidas en campos críticos, salvo que el esquema permita explícitamente extensiones.
- Validar referencias a perfiles, workstreams, proveedores y comandos.
- No almacenar tokens ni contraseñas.
- No aceptar que una configuración de tarea modifique políticas de seguridad globales.
- Permitir desactivar módulos sin eliminar su configuración.
- Registrar la versión del esquema para permitir migraciones.

## 6. Modelo de estados

Forge debe distinguir al menos tres estados independientes:

### Estado de la tarea
`proposed → approved → assigned → in_progress → in_review → integrated → completed`

Estados alternativos: `blocked`, `rejected`, `cancelled`.

### Estado de ejecución
`queued → authorized → running → succeeded | failed | cancelled | blocked | incomplete`

### Estado de integración
`not_proposed → pull_request_open → checks_passed → review_approved → merged → validated`

Una tarea puede tener varias ejecuciones. Una ejecución puede fallar sin cerrar la tarea. Un PR con checks verdes no implica aprobación humana. Una fusión no implica validación posterior completada.

## 7. Políticas de seguridad

### 7.1 Autorización

- Verificar permisos reales mediante el proveedor de repositorio.
- No usar etiquetas, comentarios o texto del Issue como prueba de identidad.
- La acción de lanzar agentes requiere autorización explícita.
- La autorización debe estar vinculada a una tarea y a un alcance.
- Si el proveedor no puede confirmar el permiso, bloquear la ejecución con escritura.

### 7.2 Ejecución

- Jobs que ejecutan código no confiable no reciben permisos de escritura ni secretos.
- Separar preparación, ejecución, publicación de PR y notificación.
- Limitar concurrencia por tarea.
- Prevenir ejecuciones duplicadas.
- Tratar contenido externo como datos no confiables.
- Aplicar límites de tiempo, presupuesto y archivos.
- Registrar el resultado incluso cuando el proveedor falla antes de completar un turno.

### 7.3 Integración

- El agente desarrollador no debe fusionar su propio PR por defecto.
- La integración requiere checks aplicables y revisión autorizada.
- La validación global ocurre después de integrar.
- La política de branch protection debe verificarse en el host, no asumirse por documentación.

### 7.4 Automatizaciones destructivas

Limpieza de ramas, borrado de recursos y otras operaciones irreversibles:
- Desactivadas por defecto.
- Requieren permisos separados.
- Deben tener modo de simulación/dry-run.
- Deben emitir un resumen de decisiones.
- Ante evidencia insuficiente, conservar el recurso.
- Deben disponer de exclusiones configurables y política de reversión cuando sea posible.

## 8. Pruebas de arquitectura

Antes de declarar estable una capacidad:

1. **Unitarias:** reglas puras, transiciones, selección y políticas.
2. **Contrato:** adaptadores cumplen interfaces y esquemas.
3. **Integración:** interacción con sandbox o repositorio de prueba.
4. **Seguridad:** permisos, secretos, contenido no confiable y fallos de API.
5. **Idempotencia:** eventos repetidos no duplican acciones ni corrompen estado.
6. **Concurrencia:** eventos simultáneos no pierden cambios ni producen integraciones incompatibles.
7. **Recuperación:** fallos parciales dejan estado observable y permiten reintentar de forma segura.

Las pruebas destructivas deben realizarse en repositorios de prueba, nunca en un repositorio productivo.

## 9. Plan de implementación

### Fase A — Contratos y configuración
- Definir esquema de configuración y validación.
- Definir Task, AgentProfile, ExecutionRequest, ExecutionResult y Finding.
- Definir modelo de estados y errores.
- Crear pruebas unitarias de esquemas y políticas.

**Criterio de salida:** configuración válida/ inválida detectada de forma determinista y contratos documentados.

### Fase B — Roles y plantillas
- Normalizar perfiles neutrales.
- Crear plantillas de Issue/PR.
- Definir instrucciones comunes y entregables.

**Criterio de salida:** un proyecto puede configurar roles sin depender de un proveedor.

### Fase C — Primer adaptador funcional
- GitHub como primer host.
- Un proveedor de agentes seleccionado.
- Ejecución desde una tarea autorizada.
- Rama aislada y PR.
- CI con permisos mínimos.

**Criterio de salida:** flujo completo probado en un repositorio piloto dedicado.

### Fase D — Módulos opcionales
- Dependencias.
- Projects bridge.
- Notificaciones.
- Limpieza de ramas.
- Otros proveedores.

**Criterio de salida:** cada módulo es instalable, configurable y desactivable independientemente.

## 10. Decisiones abiertas

| ID | Decisión | Propuesta inicial |
|---|---|---|
| ARC-001 | Primer proveedor de agentes | Comenzar con uno, manteniendo el contrato neutral |
| ARC-002 | Distribución | Plantillas versionadas copiables al consumidor en la primera versión |
| ARC-003 | Configuración | `.forge/config.yml` con esquema versionado |
| ARC-004 | Seguridad ante fallos | Fail-closed en autorización, permisos y dependencias críticas |
| ARC-005 | Integración | Coordinador autorizado como actor de merge por defecto |
| ARC-006 | Automatizaciones destructivas | Opt-in, dry-run y permisos separados |
| ARC-007 | Projects | Adaptador opcional, nunca dependencia del Core |
| ARC-008 | Licencia | Pendiente de decisión del responsable |

Estas propuestas no se consideran decisiones aprobadas hasta registrarlas en `docs/DECISIONS.md`.

## 11. Criterio de aceptación de la arquitectura

La arquitectura estará lista para implementación cuando:

- Los contratos no dependan de GitHub ni de un proveedor de IA.
- El esquema de configuración esté definido y validado.
- Los límites entre Core, adaptadores, plantillas y configuración sean verificables.
- Las políticas de autorización y permisos tengan comportamiento fail-closed.
- Cada módulo opcional pueda desactivarse.
- Existan pruebas para reglas puras y contratos.
- Se haya seleccionado un repositorio piloto dedicado.
- El responsable haya aprobado las decisiones abiertas que afectan permisos, proveedor y distribución.


## 12. Contratos y componentes del Core implementados

Los contratos principales ya tienen esquemas JSON versionados en schemas/: task, agent-profile, execution-request, execution-result, audit-finding y forge-config. Son contratos de intercambio; los adaptadores deben validar los datos antes de pasarlos a las políticas. Los esquemas no implementan por sí solos autorización, ejecución ni validación de permisos.

### Políticas implementadas

La primera implementación funcional ya se encuentra en el repositorio:

- core/policies/execution-selection.mjs: selección declarativa de perfil, proveedor, modelo y presupuesto, con bloqueo ante proveedores deshabilitados o modelos no permitidos.
- core/policies/dependencies.mjs: evaluación pura de liberación y despacho condicionado por autorización, evento, antigüedad de la solicitud y CI.
- core/policies/project-sync.mjs: mapeo configurable de etiquetas, normalización de estados y construcción de snapshots.
- core/policies/branch-cleanup.mjs: decisión conservadora de retención de ramas; no ejecuta borrados.
- core/policies/execution-outcome.mjs: detección de fallas sin trabajo a partir de un resultado normalizado del proveedor.

Las políticas se prueban con Node.js nativo. El workflow Forge Core Tests solo ejecuta comprobaciones de sintaxis y pruebas unitarias; no tiene permisos de escritura ni inicia agentes.


## 13. Primeros adaptadores y cargador de configuración

Se incorporaron las primeras implementaciones de frontera para convertir el diseño en componentes ejecutables:

- `adapters/github/read-only.mjs`: adaptador GET-only para repositorio, Issues, PR, permisos de colaborador y checks. Normaliza respuestas y falla ante errores o paginación incompleta.
- `core/config/load-config.mjs`: carga YAML mediante parser inyectado, valida el esquema con validador inyectado y verifica referencias cruzadas entre proveedores, modelos, perfiles y presupuestos.
- `adapters/providers/contract.mjs`: registro de proveedores y puerta de despacho que exige opt-in del runtime, autorización válida, proveedor habilitado, modelo permitido, credencial y adaptador disponible.

Estos componentes son cimientos de integración, no integraciones productivas completas. El adaptador GitHub no tiene operaciones de escritura ni lee branch protection. El cargador no incluye parser YAML ni validador JSON Schema; el host debe suministrarlos. El contrato de proveedor no implementa un SDK real, aislamiento de workspace, timeout forzado ni creación de PR.

Las pruebas actuales usan dobles locales y validan las puertas y normalizaciones. La integración real requiere pruebas en un repositorio sandbox y revisión de permisos.


## 14. Primera capa del runtime de agentes

Se incorporó `core/runtime/agent-runtime.mjs` como orquestador neutral y deshabilitado por defecto. El módulo aplica puertas previas de autorización y configuración, solicita un workspace a un adaptador inyectado, despacha mediante el contrato común de proveedores, solicita validación y normaliza el resultado. La liberación del workspace se intenta incluso ante errores.

Los adaptadores de workspace y validación son contratos inyectados. Se incluyen dobles mock para pruebas, sin filesystem, shell, red ni llamadas a modelos. Por tanto, esta implementación no es todavía un sandbox ni un runtime productivo. La cancelación es cooperativa; los límites de pasos y tiempo deben ser aplicados por el adaptador/host y no se consideran forzados por el Core. La siguiente etapa requiere diseñar e implementar un workspace aislado verificable antes de habilitar ejecución real.


## 15. Workspace Manager: política y ciclo de vida

Se incorporó `core/runtime/workspace-manager.mjs` para administrar la provisión y destrucción de workspaces mediante un backend inyectado. El manager exige política explícita de denegación de red, secretos y mounts del host; rutas relativas; allowlist de comandos; límite de workspaces concurrentes y duración acotada por la tarea.

El backend debe declarar una attestation que cubra aislamiento (container/microVM/VM), red, mounts, socket Docker, secretos, filesystem, comandos, recursos, pasos, duración y carácter efímero. Si no satisface el contrato, el manager rechaza el entorno y solicita su destrucción.

La attestation es una declaración del backend confiable, no una prueba independiente de aislamiento. El backend mock solo sirve para pruebas. No existe todavía un backend concreto que cree contenedores o microVM, aplique controles del kernel y demuestre resistencia a escapes. El runtime continúa deshabilitado por defecto y no debe conectarse a un backend real hasta superar pruebas de seguridad en un entorno desechable.


## 16. Modalidades de ejecución intercambiables

Forge define un contrato asíncrono común para delegar trabajos en distintas infraestructuras. GitHub Actions es la modalidad objetivo durante el desarrollo; una modalidad native_backend queda reservada para una etapa futura y permanece deshabilitada. La selección de modo no autoriza ejecuciones: la habilitación del host y la configuración del proyecto deben aprobarse por separado. Ver [Modalidades de ejecución](EXECUTION-MODES.md) y [Execution Adapter Contract](../adapters/execution/contract.mjs).
