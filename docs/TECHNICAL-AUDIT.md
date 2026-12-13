# Metodología de auditoría técnica

## Propósito

Determinar el estado verificable de un sistema, identificar defectos demostrables, evaluar riesgos concretos y documentar oportunidades de mejora proporcionales. La auditoría no busca producir hallazgos por obligación ni promover refactorizaciones sin beneficio demostrado.

**Una conclusión técnica requiere evidencia verificable.** Una sospecha puede orientar una investigación, pero no constituye por sí sola un hallazgo confirmado.

## Tipos de revisión

- **Estática:** código, estructura, dependencias, configuración y datos sin ejecutar el sistema.
- **Dinámica:** comportamiento mediante ejecución, pruebas, simulaciones o reproducción de escenarios.
- **Documental:** contraste entre documentación, decisiones vigentes y la implementación.
- **Integración:** interacción entre componentes y verificación de contratos, límites y comportamiento conjunto.

Cada conclusión indica qué tipo de revisión la respalda.

## Áreas de revisión

Adaptar al producto. Una taxonomía inicial:

1. Arquitectura y organización.
2. Lógica funcional y reglas de negocio.
3. Datos y persistencia.
4. Interfaces e integración.
5. Seguridad y privacidad.
6. Rendimiento y uso de recursos.
7. Experiencia de usuario y accesibilidad.
8. Pruebas, operación y mantenibilidad.

## Flujo de auditoría

1. Definir objetivo, alcance y exclusiones.
2. Identificar componentes, archivos, funciones e interfaces.
3. Examinar implementación y dependencias.
4. Registrar hechos observables y sus fuentes.
5. Comparar con requisitos, contratos o comportamiento esperado.
6. Analizar condiciones de ocurrencia e impacto.
7. Clasificar el resultado y justificar la clasificación.
8. Documentar evidencia suficiente para reproducir o verificar.
9. Definir validación necesaria.
10. Registrar limitaciones y asuntos no examinados.

No saltar de una sospecha a una recomendación de modificación.

## Clasificación de descubrimientos

| Código | Categoría | Criterio |
|---|---|---|
| D1 | Defecto confirmado | Evidencia suficiente de comportamiento incorrecto respecto de un requisito, contrato o comportamiento esperado. |
| D2 | Riesgo potencial | Condición técnica concreta que podría causar un problema bajo circunstancias identificables; el fallo no está demostrado. |
| D3 | Oportunidad de mejora | El sistema cumple, pero existe una mejora justificada y proporcional. |
| D4 | Observación informativa | Dato relevante sin defecto, riesgo ni mejora inmediata demostrados. |

## Severidad e impacto

| Nivel | Severidad | Criterio general |
|---|---|---|
| P1 | Crítica | Compromete una función esencial, integridad de datos o continuidad del servicio de forma grave. |
| P2 | Alta | Afecta significativamente una función o componente central. |
| P3 | Media | Impacto acotado en funciones secundarias, rendimiento, mantenimiento o experiencia. |
| P4 | Baja | Impacto menor y localizado. |

La severidad considera alcance, frecuencia o condiciones de ocurrencia, recuperabilidad y consecuencias. No asignar severidad arbitraria si el impacto no puede identificarse.

**Severidad no es prioridad.** Severidad describe impacto técnico; prioridad define cuándo abordar el asunto y corresponde a la planificación.

## Confianza

| Nivel | Confianza | Criterio |
|---|---|---|
| C3 | Alta | Evidencia directa, completa y consistente. |
| C2 | Media | Evidencia relevante, pero falta verificar alguna condición o interacción. |
| C1 | Baja | Evidencia parcial o aspectos importantes aún no confirmados. |

Una confianza baja implica investigación pendiente; no permite presentar una conjetura como conclusión definitiva.

## Registro de hallazgos

Utilizar identificadores estables como `AUD-001`. Cada hallazgo contiene:

- ID, título, área y estado.
- Clasificación D1–D4.
- Severidad P1–P4 y confianza C1–C3, justificadas.
- Contexto y alcance examinado.
- Hecho observado, separado de la interpretación.
- Evidencia: ruta, símbolo, fragmento, configuración, resultado de prueba o referencia verificable.
- Análisis técnico y condiciones de ocurrencia.
- Impacto o riesgo concreto.
- Recomendación proporcional.
- Validación propuesta o ejecutada.
- Dependencias, decisión e historial.

Estados sugeridos: Open, Investigating, Confirmed, In Progress, Resolved, Rejected, Accepted.

Un hallazgo no se marca Resolved solo porque se haya modificado un archivo: requiere evidencia de que la corrección funciona. Un hallazgo Accepted conserva la decisión explícita, responsable, fecha y justificación.

## Independencia y autoridad

- El auditor examina y documenta; no implementa automáticamente las recomendaciones.
- El coordinador revisa consistencia, duplicados y trazabilidad.
- El responsable del proyecto decide si acepta, descarta o autoriza una intervención.
- Solo después de la autorización se crea o actualiza un Issue de implementación.
- Una auditoría del propio trabajo puede ser una revisión útil, pero no debe presentarse como verificación independiente.

## Calidad y limitaciones

Antes de publicar un hallazgo, confirmar que corresponde al estado actual del sistema, tiene evidencia concreta, separa hecho e interpretación, explica impacto, justifica clasificación y severidad, y propone una validación.

Documentar pruebas no ejecutadas como pendientes. Registrar alcance no examinado y limitaciones de entorno. La ausencia de hallazgos no certifica ausencia de defectos ni equivale a una certificación de seguridad.
