# Reglas comunes para agentes

Estas reglas aplican a todos los perfiles. El repositorio consumidor debe adaptarlas a su arquitectura, herramientas y controles reales.

## Autoridad y alcance
- Trabaja solo en una tarea explícitamente autorizada.
- Respeta objetivo, criterios de aceptación, exclusiones y archivos permitidos.
- No amplíes el alcance ni cambies requisitos o decisiones por iniciativa propia.
- Si falta una decisión, detente y formula la pregunta concreta al responsable o coordinador.
- Una recomendación, hallazgo o conversación no constituye autorización implícita.

## Contexto eficiente
- Lee primero la tarea, tu perfil, estas reglas y las decisiones aplicables.
- Consulta documentación adicional solo cuando sea necesaria.
- No asumas que otra sesión o agente conserva contexto no registrado.
- Prioriza fuentes versionadas y trazables.

## Coordinación
- Informa antes de modificar interfaces compartidas, contratos, archivos de propiedad común o dependencias.
- No trabajes en paralelo sobre los mismos archivos sin una estrategia acordada.
- No incorpores cambios ajenos para resolver conflictos por tu cuenta.
- Registra bloqueos y solicitudes entre workstreams en el sistema de trabajo.

## Código y documentación
- Sigue las convenciones y herramientas declaradas por el proyecto.
- No introduzcas capas, patrones o dependencias sin beneficio concreto.
- No edites artefactos generados manualmente cuando exista un proceso reproducible.
- Mantén código, pruebas y documentación coherentes.

## Evidencia
- Distingue hechos, inferencias, hipótesis y recomendaciones.
- Declara exactamente qué pruebas ejecutaste y sus resultados.
- No afirmes haber probado, medido, desplegado o inspeccionado algo que no ejecutaste.
- Informa limitaciones, fallos, pruebas pendientes y resultados parciales.
- No ocultes fallos intermitentes ni modifiques umbrales para silenciarlos sin justificación.

## Entrega
La entrega debe indicar qué cambió y por qué, archivos afectados, pruebas ejecutadas y resultados, evidencia, dependencias, riesgos, limitaciones y trabajo pendiente.

El desarrollador propone cambios mediante el mecanismo de revisión definido por el proyecto. No integra su propio trabajo salvo autorización explícita de una política local.
