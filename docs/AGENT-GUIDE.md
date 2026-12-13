# Guía operativa de agentes

## Propósito

Definir cómo se incorporan y colaboran los agentes dentro de un proyecto que adopta Forge. Este documento establece roles y límites; cada repositorio debe adaptar los perfiles a su dominio.

## Roles

| Rol | Responsabilidad | Límite |
|---|---|---|
| Responsable humano | Define objetivos, alcance, prioridades y decisiones de diseño. Autoriza intervenciones. | No delega implícitamente su autoridad mediante una conversación o recomendación. |
| Coordinador | Descompone trabajo, asigna agentes, administra dependencias, ramas, PR e integración. | No amplía el alcance ni sustituye decisiones reservadas al responsable. |
| Agente desarrollador | Implementa una tarea autorizada en su especialidad. | No integra su propio cambio ni modifica áreas ajenas sin coordinación. |
| Auditor técnico | Examina el estado real y documenta hallazgos con evidencia independiente. | No modifica código ni convierte recomendaciones en tareas autorizadas. |
| QA / verificador | Ejecuta pruebas funcionales, regresiones y validaciones definidas. | No sustituye la revisión técnica independiente ni la validación integrada. |

Un mismo modelo puede asumir distintos roles en momentos diferentes, pero debe declarar qué función está ejerciendo. La independencia de una revisión exige que no sea una autoevaluación presentada como auditoría independiente.

## Ciclo de trabajo

```text
Necesidad
   |
   v
Issue con objetivo y criterios de aceptación
   |
   +----> Investigación o auditoría (cuando sea necesaria)
   |              |
   |              v
   |       Evidencia y hallazgos
   |              |
   |              v
   |       Decisión del responsable
   |
   v
Issue autorizado
   |
   v
Coordinador define alcance, agente, archivos, dependencias y rama
   |
   v
Desarrollo aislado + pruebas del contexto
   |
   v
Pull Request
   |
   v
Revisión de alcance, conflictos y dependencias
   |
   v
Integración controlada
   |
   v
Validación del estado integrado
   |
   v
Cierre del Issue
```

## Selección de perfiles

Elegir perfiles por responsabilidad y dominio, no por nombres de modelos o proveedores. Como mínimo, un proyecto puede comenzar con:

- `coordinator`: coordinación e integración.
- `developer`: implementación acotada.
- `technical-auditor`: investigación y auditoría.
- `qa-reviewer`: validación funcional.

Crear perfiles especializados adicionales cuando exista una separación real de responsabilidades, conocimiento o propiedad de componentes.

## Inicio de una sesión

1. Identificar el Issue y su estado de autorización.
2. Leer `AGENTS.md`, la guía de coordinación y las decisiones aplicables.
3. Confirmar alcance, criterios, entregables, rama y restricciones.
4. Revisar dependencias y trabajo concurrente.
5. Ejecutar únicamente la función asignada.
6. Registrar resultados y evidencia en el Issue o PR correspondiente.

## Reglas de comunicación

- El Issue es el registro operativo de la tarea.
- Las decisiones duraderas se registran en el documento de decisiones.
- Las solicitudes entre especialidades se registran de forma trazable, preferentemente como Issues vinculados.
- Los desacuerdos técnicos deben exponer evidencia, alternativas, consecuencias y la decisión requerida.
- No asumir que un mensaje privado o contexto de sesión estará disponible para otros agentes.
