# Forge

**Forge** es un modelo operativo reutilizable para el desarrollo de software asistido por IA.

Define cómo colaboran los responsables humanos, los coordinadores, los agentes especialistas y los revisores independientes mediante autorización explícita, trabajo trazable, implementación aislada, revisión basada en evidencia e integración controlada.

Forge es una metodología y un punto de partida para repositorios. No es un runtime, no depende de un proveedor de agentes concreto y no promete que los agentes puedan operar de forma segura sin supervisión.

## Principios

1. **Autoridad humana:** el responsable del proyecto decide alcance, prioridades, comportamiento del producto y diseño.
2. **Autorización explícita:** investigar, recomendar e implementar son actividades distintas.
3. **Trazabilidad:** el trabajo, las decisiones, la evidencia y los cambios de código quedan enlazados.
4. **Especialización:** cada agente recibe responsabilidades acotadas e interfaces explícitas.
5. **Verificación independiente:** implementar y revisar técnicamente son responsabilidades distintas.
6. **Integración controlada:** los cambios se proponen mediante Pull Requests y los integra un coordinador autorizado.
7. **Evidencia antes que afirmaciones:** se reportan solo las pruebas realmente ejecutadas y las conclusiones respaldadas por evidencia verificable.
8. **Portabilidad:** el contexto esencial se conserva en archivos versionados y legibles por herramientas.

## Flujo completo

`Necesidad → Issue → (Investigación / auditoría si hace falta) → Decisión humana → Tarea autorizada → Asignación → Implementación aislada → Pull Request → Revisión → Fusión controlada → Validación integrada → Cierre`

## Inicio rápido: flujo de desarrollo

El detalle de cada paso está en el [flujo de desarrollo](docs/DEVELOPMENT-WORKFLOW.md). En resumen:

1. **Abrir un Issue** con la plantilla que corresponda (tarea, bug o auditoría). La plantilla asigna la etiqueta `type:task`, `type:bug` o `type:audit`; las etiquetas deben existir en el repositorio.
2. **Autorizar:** el responsable humano acepta, ajusta o rechaza el trabajo en el mismo Issue. Un hallazgo o una sugerencia no autoriza nada por sí solo.
3. **Asignar e implementar en una rama propia:** el coordinador define alcance, archivos, dependencias y rama; el agente trabaja solo dentro del Issue. Nunca hay push directo a `main`.
4. **Abrir un Pull Request** enlazado al Issue, con archivos cambiados, pruebas ejecutadas y sus resultados reales, riesgos y limitaciones. La CI (`npm run check` y `npm test`) corre sola en cada PR.
5. **Revisar y fusionar:** el coordinador revisa alcance, solapamientos y evidencia, y fusiona solo con la CI en verde y la integración autorizada. El autor no fusiona su propio PR.
6. **Validar y cerrar:** comprobar la CI sobre `main` después de la fusión y cerrar el Issue cuando se cumplen los criterios de aceptación.

## Qué está activo hoy

| Activo (desarrollo) | Apagado a propósito (pensado para producción) |
|---|---|
| Issues con plantillas y etiquetas `type:*` | Ejecución automática de agentes desde Issues (`execution.runtime_enabled: false`) |
| Ramas propias y Pull Requests contra `main` | Despacho de workflows desde el host (`dispatchEnabled: false`) |
| CI de pruebas del núcleo en cada PR y en `main` | Workflow de preflight: solo valida y devuelve un resultado bloqueado |
| Revisión y fusión por el coordinador | Backend de ejecución propio (`native_backend`) |
| Registro de decisiones en `docs/DECISIONS.md` | Sincronización con Projects, liberación de dependencias y limpieza de ramas |
| Flujos de Nemotron (prueba de conexión, auditoría, benchmark), solo si configuras su secreto | Proveedores de agentes del ejemplo de configuración |

Para activar Nemotron, agrega el secreto `NVIDIA_API_KEY` en **Settings → Secrets and variables → Actions**. Sin él, esos flujos se saltan con un aviso y no fallan.

Las partes apagadas tienen contratos, políticas y pruebas, pero no deben habilitarse sin revisar permisos, secretos, límites de gasto y aislamiento.

## Guía del repositorio

### Método
- [Guía operativa para agentes](docs/AGENT-GUIDE.md)
- [Flujo de desarrollo](docs/DEVELOPMENT-WORKFLOW.md)
- [Gestión y coordinación del proyecto](docs/PROJECT-COORDINATION.md)
- [Metodología de auditoría técnica](docs/TECHNICAL-AUDIT.md)
- [Registro de decisiones](docs/DECISIONS.md)
- [Instrucciones para agentes](AGENTS.md)

### Plantillas
- [Perfiles de agentes reutilizables](templates/agents/README.md)
- [Perfiles locales de agentes](.agents/README.md)
- [Plantillas de proyecto](templates/project/)
- [Plantillas de Issue](.github/ISSUE_TEMPLATE/)

### Núcleo y configuración
- [Arquitectura objetivo](docs/ARCHITECTURE.md)
- [Guía de configuración](docs/CONFIGURATION.md)
- [Ejemplo de configuración](.forge/config.example.yml)
- [Esquemas JSON de contratos](schemas/)
- [Cargador de configuración](core/config/load-config.mjs)
- [Módulos de políticas del núcleo](core/policies/)
- [Runtime de agentes](core/runtime/agent-runtime.mjs)
- [Execution Controller](core/runtime/execution-controller.mjs)
- [Límites del runtime](core/runtime/README.md)
- [Contrato del Workspace Manager](core/runtime/WORKSPACE-MANAGER.md)
- [Pruebas del núcleo](tests/)

### Adaptadores y host
- [Límites y seguridad de los adaptadores](adapters/README.md)
- [Modalidades de ejecución](docs/EXECUTION-MODES.md)
- [Contrato del adaptador de ejecución](adapters/execution/contract.mjs)
- [Contrato de proveedores](adapters/providers/contract.mjs)
- [Adaptador GitHub de solo lectura](adapters/github/read-only.mjs)
- [Adaptador de ejecución GitHub Actions](adapters/github/actions-execution.mjs)
- [Cliente REST de GitHub Actions](adapters/github/rest-client.mjs)
- [Composición del host de ejecución](adapters/github/execution-host.mjs)
- [Decodificador de artefactos](adapters/github/artifact-decoder.mjs)
- [Almacén JSON de ejecuciones](adapters/storage/json-execution-store.mjs)
- [API del servicio host local](adapters/host/README.md)
- [Bootstrap y CLI del host](adapters/host/BOOTSTRAP.md)
- [CLI del host](bin/forge.mjs)

### Automatización
- [CI de pruebas del núcleo](.github/workflows/core-tests.yml)
- [Workflow de preflight](.github/workflows/execution-preflight.yml)
- [Integración con NVIDIA Nemotron](docs/NVIDIA-NEMOTRON.md)
- [Benchmark de confiabilidad de Nemotron](docs/NEMOTRON-RELIABILITY-BENCHMARK.md)

## Configurar GitHub después de usar la plantilla

"Use this template" copia los archivos, pero no la configuración del repositorio. En tu copia, haz esto una vez:

1. **Proteger `main`:** en **Settings → Rules → Rulesets**, elige **New ruleset → Import a ruleset**, sube [`.github/rulesets/main.json`](.github/rulesets/main.json) y pulsa **Create**. La regla impide borrar `main` y reescribir su historia, y exige un Pull Request con la prueba `test` en verde. Ese nombre debe coincidir con el job de la [CI](.github/workflows/core-tests.yml); si lo cambias, cambia ambos.
2. **Borrar ramas al fusionar:** en **Settings → General**, activa **Automatically delete head branches**.
3. **Crear las etiquetas** `type:task`, `type:bug` y `type:audit` en **Issues → Labels**. Las plantillas de Issue las asignan, y GitHub las ignora si no existen.
4. **Nemotron (opcional):** agrega el secreto `NVIDIA_API_KEY` en **Settings → Secrets and variables → Actions**.

## Adoptar Forge

1. Leer la metodología y decidir qué controles corresponden al riesgo y la escala del proyecto.
2. Definir el responsable humano y la autoridad del coordinador.
3. Adaptar workstreams, etiquetas, criterios de aceptación y comandos de validación.
4. Configurar permisos del repositorio y protección de ramas para que se cumpla el flujo previsto (ver [Configurar GitHub después de usar la plantilla](#configurar-github-después-de-usar-la-plantilla)).
5. Copiar y adaptar los perfiles reutilizables y las plantillas de proyecto.
6. Validar la configuración del proyecto y ejecutar las pruebas de políticas del núcleo.
7. Agregar integraciones de proveedores y automatización solo después de revisar permisos y efectos secundarios.
8. Registrar las adaptaciones locales y las decisiones duraderas.

No copiar supuestos propios de un proyecto al framework sin evaluar si son aplicables en general.

## Evolución de la infraestructura

Forge debe usar primero las capacidades que ya ofrece el entorno de GitHub del proyecto antes de agregar infraestructura.

- Empezar con GitHub Issues, Pull Requests, Actions, runners alojados y artefactos de workflow para coordinar y ejecutar tareas.
- Agregar un servicio externo solo cuando un requisito concreto no pueda cubrirse bien con lo que ya ofrece GitHub.
- Mantener las integraciones detrás de adaptadores explícitos, para que agregar o reemplazar un proveedor no obligue a cambiar el núcleo de Forge.
- Preferir capacidad por uso o ya incluida; incorporar infraestructura de pago solo cuando su valor operativo justifique el costo.

GitHub es el punto de partida por defecto, no una restricción permanente. Servicios como Vercel o proveedores de workspaces administrados pueden sumarse como capacidades complementarias cuando haga falta.

## Alcance

Forge entrega un proceso base. No impone lenguaje de programación, arquitectura, stack de pruebas, modelo de IA, plataforma de agentes ni estrategia de despliegue; esas decisiones pertenecen a cada proyecto que lo adopte.

## Licencia

Forge se distribuye bajo la [licencia MIT](LICENSE).
