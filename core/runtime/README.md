# Agent runtime

`core/runtime/agent-runtime.mjs` implementa la primera capa de orquestación neutral de Forge.

## Responsabilidades

1. Rechazar ejecuciones si el runtime no está habilitado explícitamente.
2. Verificar autorización, envelope, proveedor, modelo y disponibilidad del adaptador.
3. Solicitar un workspace aislado a un adaptador inyectado.
4. Despachar la ejecución al proveedor mediante el contrato común.
5. Solicitar validación posterior y normalizar las pruebas.
6. Registrar estado, tiempos, archivos, artefactos y limitaciones.
7. Intentar liberar el workspace incluso ante errores.

El ciclo de vida y la política de aislamiento se implementan en [Workspace Manager](WORKSPACE-MANAGER.md). El manager puede inyectarse directamente como `workspaceAdapter` del runtime.\n\n## Contratos inyectados

- Workspace: `create({ request, signal })` y `dispose({ request, workspace })`.
- Provider: `execute({ request, credential, context })`.
- Validation: `run({ request, workspace, providerResult, signal })`.

El Core no implementa filesystem, shell, red, contenedores ni SDK de IA. El host debe proporcionar un workspace realmente aislado y herramientas con permisos mínimos.

## Estado y límites de esta versión

- Incluye adaptadores mock deterministas para pruebas.
- No ejecuta comandos ni modifica archivos.
- No conecta proveedores reales.
- No implementa un sandbox concreto.
- La señal de cancelación es cooperativa: los adaptadores deben respetarla. No se afirma que un proveedor que ignore AbortSignal pueda detenerse forzosamente.
- `max_steps` y `timeout_minutes` se entregan al adaptador; su aplicación efectiva requiere soporte del host/proveedor.
- La limpieza fallida convierte un resultado exitoso en `incomplete`.

El runtime permanece deshabilitado por defecto. Esta implementación es una base de orquestación y no una plataforma de ejecución productiva.
