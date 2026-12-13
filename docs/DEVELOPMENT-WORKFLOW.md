# Flujo de desarrollo

## Objetivo

Establecer un proceso repetible para transformar trabajo autorizado en cambios revisables e integrados, manteniendo aislamiento entre implementaciones y controlando los riesgos de concurrencia.

## Fuentes de verdad

| Información | Fuente principal |
|---|---|
| Trabajo pendiente, bugs e investigaciones | GitHub Issues |
| Estado y planificación | GitHub Projects (si se utiliza) |
| Propuesta y revisión de cambios | Pull Requests |
| Decisiones duraderas | `docs/DECISIONS.md` |
| Conocimiento técnico y auditorías | Documentación versionada |
| Historial de implementación | Git commits |

Evitar listas paralelas que contradigan el estado operativo de Issues y PRs.

## Flujo obligatorio de referencia

1. **Registrar:** crear o identificar un Issue para cada unidad de trabajo no trivial.
2. **Definir:** describir objetivo, contexto, alcance, exclusiones y criterios de aceptación.
3. **Investigar:** cuando falte conocimiento o exista riesgo, realizar investigación o auditoría antes de decidir una modificación.
4. **Autorizar:** el responsable humano acepta, rechaza o ajusta la intervención propuesta.
5. **Asignar:** el coordinador define responsable, especialidad, archivos/componentes, dependencias, rama y validaciones.
6. **Implementar:** el agente trabaja en una rama independiente y limita los cambios al Issue.
7. **Verificar:** el desarrollador ejecuta pruebas pertinentes y registra resultados reales.
8. **Proponer:** abrir un PR contra la rama principal, enlazando el Issue.
9. **Revisar:** comprobar alcance, calidad, dependencias, solapamientos, conflictos y evidencia.
10. **Integrar:** el coordinador u otro integrador expresamente autorizado realiza la fusión.
11. **Validar:** ejecutar las comprobaciones sobre el estado integrado; investigar cualquier regresión.
12. **Cerrar:** cerrar el Issue cuando los criterios se cumplan y la validación requerida esté completa.

## Ramas y pull requests

Convención sugerida: `agent/<issue>-<workstream>-<short-description>`. Adaptar a las convenciones del repositorio.

- Cada tarea con cambios de código utiliza una rama propia.
- Los PR apuntan a la rama principal definida por el proyecto.
- El PR incluye referencia al Issue, resumen, archivos, pruebas, resultados, riesgos y limitaciones.
- No hacer push directo a la rama principal.
- El desarrollador no fusiona su propio PR en el modelo estándar de Forge.
- La protección efectiva requiere configurar branch protection / rulesets en GitHub; la documentación por sí sola no impone permisos.

## Coordinación de concurrencia

Antes de asignar una tarea, el coordinador revisa:

- Archivos y componentes que ya están siendo modificados.
- Contratos, interfaces y datos compartidos.
- Dependencias entre PR y orden de integración.
- Ramas base y divergencia respecto de la rama principal.
- Posibles conflictos funcionales aunque no existan conflictos textuales.

Cuando dos tareas se solapan, el coordinador debe secuenciarlas, delimitar propiedad de archivos o acordar una interfaz explícita. No integrar PR incompatibles para mantener velocidad aparente.

## Validación

Distinguir tres niveles:

- **Validación local:** pruebas ejecutadas por el agente sobre su cambio.
- **Revisión del PR:** inspección de diff, criterios, riesgos y evidencia.
- **Validación integrada:** pruebas sobre el conjunto después de la fusión.

Una CI verde no sustituye la revisión de alcance ni la aprobación de integración. Una prueba no ejecutada debe declararse como pendiente.

## Dependencias y solicitudes entre equipos

Usar relaciones nativas de GitHub (`blocked by` / `blocking`) cuando estén disponibles. Una solicitud entre workstreams debe identificar origen, destino, contexto, resultado esperado, criterios y dependencias. Registrar la respuesta en el mismo Issue.

## Cierre

Antes de cerrar, comprobar:

- Criterios de aceptación satisfechos.
- PR integrado y enlazado cuando corresponda.
- Validación integrada completada o excepción explícitamente aprobada.
- Documentación y decisiones actualizadas.
- Limitaciones y trabajo pendiente registrados.
