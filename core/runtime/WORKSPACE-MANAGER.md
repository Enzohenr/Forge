# Workspace Manager

`core/runtime/workspace-manager.mjs` administra el ciclo de vida y la política declarativa de workspaces para agentes.

## Contrato del backend

El backend host debe implementar:

- `provision({ execution_id, policy, limits, signal })` → `{ handle, workspace_id, attestation }`
- `destroy({ handle })` → libera todos los recursos del entorno.

La attestation debe declarar:

- aislamiento `container`, `microvm` o `vm`;
- red deshabilitada;
- mounts del host deshabilitados;
- socket Docker inaccesible;
- secretos no inyectados;
- límites de recursos aplicados;
- política de filesystem aplicada.

Si falta una garantía, el manager rechaza el workspace y solicita destruir el recurso provisionado.

## Política mínima

La configuración exige explícitamente:

- `network: "disabled"`;
- `secrets: "none"`;
- `host_mounts: false`;
- rutas relativas de lectura/escritura;
- lista explícita de comandos permitidos.

Las rutas de escritura deben estar dentro de `request.allowed_paths` cuando la Issue declare ese alcance. La duración se limita al menor valor entre el presupuesto de la tarea y el máximo del manager. También existe un máximo de workspaces activos.

## Límite de confianza

La attestation es una declaración del backend de confianza, no una prueba criptográfica ni una verificación independiente del kernel. El manager no crea contenedores, no ejecuta procesos y no puede demostrar por sí solo que un backend cumple lo declarado.

`createMockWorkspaceBackend()` es exclusivamente para tests: no crea contenedores ni aísla procesos. No usarlo en ejecución real.

## Estado

Implementación de contrato y lifecycle management. Pendiente un backend concreto, por ejemplo un runner efímero basado en microVM o contenedor endurecido, con pruebas de escape, filesystem, red, recursos y destrucción.
