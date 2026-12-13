# Gestión y coordinación del proyecto

## Principio

La coordinación debe mantener el trabajo comprensible y verificable para cualquier colaborador autorizado, independientemente del agente, modelo o sesión utilizada.

## Reglas de gestión

1. Todo trabajo no trivial tiene un Issue.
2. Los criterios de aceptación describen resultados observables.
3. Las aclaraciones operativas se registran en el Issue.
4. Las decisiones duraderas se registran en `docs/DECISIONS.md`.
5. Los PR enlazan los Issues correspondientes.
6. Las dependencias se registran explícitamente.
7. Un hallazgo de auditoría no se convierte automáticamente en una tarea.
8. No crear tareas para trabajo ya completado sin verificar el estado actual.
9. No borrar el historial de decisiones; registrar una nueva decisión que sustituya a la anterior.
10. No asignar identidades ficticias de GitHub a agentes. Usar etiquetas o campos para representar workstreams.

## Campos sugeridos para Issues / Projects

- Status: Todo, In Progress, In Review, Blocked, Done.
- Workstream: dominio o componente responsable.
- Type: feature, bug, improvement, research, audit, documentation, coordination.
- Priority: P1–P4 (prioridad de planificación, no severidad técnica).
- Size: small, medium, large.
- Owner / Agent: persona o agente responsable, según capacidades reales de la plataforma.
- Dependencies: relaciones explícitas.
- Target: fecha objetivo solo cuando haya una estimación aprobada.

Adaptar nombres y valores a la capacidad real del proyecto. No asumir que etiquetas, campos o automatizaciones ya existen.

## Plantillas de Issue

### Tarea
- Objetivo.
- Contexto.
- Alcance incluido.
- Exclusiones.
- Criterios de aceptación.
- Dependencias.
- Autorización requerida / estado.
- Validación esperada.

### Bug
- Comportamiento esperado.
- Comportamiento observado.
- Pasos de reproducción.
- Entorno y versión.
- Evidencia.
- Frecuencia / condiciones.
- Impacto.

### Investigación / auditoría
- Pregunta u objetivo.
- Alcance y exclusiones.
- Componentes a examinar.
- Tipos de revisión.
- Evidencia esperada.
- Entregables.
- Decisión que debe habilitar.

## Coordinador: lista de control

Antes de asignar:
- ¿El Issue tiene autorización suficiente?
- ¿El alcance y los criterios son claros?
- ¿Se identificaron archivos, interfaces y dependencias?
- ¿Hay trabajo concurrente que pueda solaparse?
- ¿El perfil asignado es adecuado?
- ¿Están definidas las pruebas y el entregable?

Antes de integrar:
- ¿El PR cumple el Issue?
- ¿El diff contiene cambios ajenos?
- ¿Las pruebas reportadas son reproducibles?
- ¿Se revisaron dependencias y cambios concurrentes?
- ¿La integración está autorizada?
- ¿Está planificada la validación posterior?

## Etiquetas sugeridas

- `type:task`, `type:feature`, `type:bug`, `type:improvement`, `type:research`, `type:audit`, `type:documentation`, `type:coordination`
- `priority:P1` … `priority:P4`
- `status:blocked`, `status:waiting`
- `workstream:<name>`
- `execution:approved` (solo si el proyecto decide utilizar una etiqueta explícita de autorización)

Crear las etiquetas en GitHub antes de utilizarlas. Las plantillas de `.github/ISSUE_TEMPLATE/` asignan `type:task`, `type:bug` y `type:audit`; si esas etiquetas no existen en el repositorio, GitHub las descarta sin aviso y el Issue queda sin tipo. Una etiqueta de ejecución automatizada debe estar protegida por controles adecuados: no permitir que un agente se autoautorice.

## Automatización

Automatizar únicamente reglas estables y comprendidas. Antes de habilitar workflows que ejecuten agentes o modifiquen Issues, revisar permisos mínimos, secretos, disparadores, límites de gasto y condiciones de autorización. La automatización nunca debe ampliar la autoridad definida por el responsable humano.
