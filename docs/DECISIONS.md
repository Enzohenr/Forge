# Registro de decisiones

Este documento conserva decisiones duraderas que afectan el funcionamiento de Forge. No reemplaza las conversaciones operativas de Issues ni los detalles técnicos de cada tarea.

## Cómo registrar decisiones

Cada entrada debe incluir:

- Identificador secuencial: DEC-001, DEC-002, etc.
- Fecha.
- Estado: Proposed, Accepted, Superseded o Rejected.
- Contexto y problema.
- Decisión.
- Consecuencias y restricciones.
- Responsable de la decisión.
- Referencias a Issues / PR relacionados, cuando existan.

No borrar decisiones históricas. Cuando una decisión cambie, agregar una nueva entrada que indique cuál sustituye.

---

## DEC-001 — Autoridad humana sobre alcance y diseño

- **Estado:** Accepted
- **Fecha:** 2026-12-12
- **Contexto:** Los agentes pueden investigar, recomendar y ejecutar trabajo técnico, pero esas capacidades no deben confundirse con autoridad de producto.
- **Decisión:** El responsable humano conserva la autoridad final sobre alcance, prioridades, requisitos y decisiones de diseño. El coordinador opera dentro de la autorización recibida.
- **Consecuencias:** Los hallazgos y recomendaciones no autorizan por sí solos cambios. Las dudas de alcance deben elevarse antes de implementar.

## DEC-002 — Desarrollo aislado e integración controlada

- **Estado:** Accepted
- **Fecha:** 2026-12-12
- **Contexto:** El trabajo concurrente de varios agentes puede producir conflictos, regresiones y cambios fuera de alcance.
- **Decisión:** El modelo estándar utiliza ramas independientes y Pull Requests. El coordinador o integrador expresamente autorizado controla el orden de integración y la validación posterior. Los desarrolladores no hacen push directo a la rama principal ni fusionan su propio PR.
- **Consecuencias:** Los repositorios que adopten Forge deben configurar permisos y reglas de protección compatibles con esta política.

## DEC-003 — Separación entre auditoría y autorización de cambios

- **Estado:** Accepted
- **Fecha:** 2026-12-12
- **Contexto:** Un hallazgo técnico no determina automáticamente que una modificación sea deseable o prioritaria.
- **Decisión:** La auditoría produce evidencia, análisis y recomendaciones. El responsable decide si se acepta, descarta o convierte en trabajo autorizado.
- **Consecuencias:** Los hallazgos y los Issues de implementación mantienen trazabilidad, pero cumplen funciones distintas.


## DEC-004 — Infraestructura de ejecución intercambiable

- **Estado:** Accepted
- **Fecha:** 2026-12-12
- **Contexto:** Forge debe conservar la ventaja operacional de GitHub Actions sin cerrar la posibilidad de ejecutar agentes en infraestructura propia en el futuro.
- **Decisión:** GitHub Actions será la modalidad objetivo para desarrollo. Forge conservará un contrato de ejecución asíncrono común y una modalidad native_backend futura, deshabilitada por defecto. La selección de modalidad no habilita por sí sola la ejecución; se requieren autorización por tarea y habilitación explícita del host y del proyecto.
- **Consecuencias:** No se construirá ni contratará infraestructura propia en esta etapa. El adaptador GitHub Actions será la primera implementación concreta pendiente. El backend propio solo podrá habilitarse tras pruebas de aislamiento, límites y seguridad.
