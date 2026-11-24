# Feature: aviso-pedido-push-equipo

**Objetivo**: que el equipo del negocio reciba el aviso de un pedido nuevo **aunque no tenga el panel abierto** (push Web Push a sus dispositivos), sin duplicar el aviso que ya da el panel (Fase 1, `aviso-pedido-nuevo`).

**Rama**: `feat/aviso-pedido-push-equipo`, apilada sobre `feat/aviso-pedido-nuevo` (`e481a3a`), que a su vez está sobre `main` (`7bf0f40`).

**Alcance decidido por el usuario (2026-11-24)**: Fase 2 del plan "el negocio recibe el aviso de pedido nuevo".
- **Fase 1** (ya entregada en `aviso-pedido-nuevo`): aviso con el panel abierto (toast + notificación + sonido).
- **Fase 2** (esta feature): push al equipo con el panel cerrado.
- **Queda fuera**: websockets/SSE (el usuario decidió seguir con polling), aviso de pago confirmado, correo de pedido, push a compradores distintos del que ya existe ("tu pedido está listo").

## Specs

- **S1**: la suscripción de push de una persona del equipo queda **atada a su usuario y a su negocio**: la fila de `push_subscriptions` guarda `userId`, `businessId` y `role`. La suscripción de un visitante sin sesión sigue siendo anónima y sigue funcionando como hoy.
- **S2**: `push_subscriptions` gana tres columnas nullable (`userId`, `businessId`, `role`) y un índice por `businessId`; la migración no borra ni reescribe filas.
- **S3**: cuando entra un pedido, la API manda un push **"Nuevo pedido"** a los dispositivos del equipo del negocio, con el nombre de quien compró y el total.
- **S4**: el push **no** se manda a un dispositivo que está mirando el panel: ese dispositivo ya vio el aviso de la Fase 1 y no debe oírlo dos veces.
- **S5**: un push que falla **nunca** rompe el pedido: el error se loguea y el pedido queda igual.
- **S6**: el panel tiene un interruptor para activar y desactivar las notificaciones del negocio, y avisa de los navegadores que no las delivers (Brave, Opera).
- **S7**: el comprador **no** recibe los avisos del negocio: el push del negocio sólo alcanza suscripciones con `role` OWNER o EMPLOYEE.
- **S8**: el flujo del comprador no cambia: su aviso de "tu pedido está listo" sigue yendo por dispositivo, como hoy.
- **S9**: el negocio ajeno nunca recibe el push: la búsqueda es por `businessId` de la sesión.

## Contrato de la API

### `POST /push/subscribe`
- Pide `X-Device-Id` (o el `deviceId` del cuerpo) y el `endpoint` + `keys`.
- **Con sesión** (OWNER/EMPLOYEE/BUYER): ata la suscripción a `req.user.id`, `req.user.businessId` y `req.user.role`.
- **Sin sesión**: la suscripción queda anónima (`userId`, `businessId` y `role` en null), como hoy.
- La respuesta no cambia: `{ id, endpoint }`.
- La sesión es **opcional**: un visitante sin sesión puede suscribirse (S1). El guard nuevo no rechaza a nadie.

### `GET /push/mine`
- Igual que hoy, pero cada fila suma `role` (nullable) y `businessId` (nullable). El frontend usa eso para saber si el dispositivo ya está atado al equipo.

### `GET /orders/business/recent`
- Igual que hoy, y además **marca el dispositivo como presente**: el header `X-Device-Id` dice qué dispositivo está mirando el panel.

### Tabla `push_subscriptions`
- `userId` uuid nullable → `users(id)` ON DELETE CASCADE.
- `businessId` uuid nullable → `businesses(id)` ON DELETE CASCADE.
- `role` `users_role_enum` nullable.
- Índice `IDX_push_subscriptions_businessId` sobre `("businessId")`.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 | — | tracker | `docs(odd): track the push to the team` |
| T2 | S1, S2, S7 | API: migración, entidad, servicio de suscripciones, guard opcional, `GET /push/mine` | `feat(api): the push subscription belongs to the team` |
| T3 | S4 | API: presencia del dispositivo (en memoria) + la marcación en el polling del panel | `feat(api): the panel says which device is looking` |
| T4 | S3, S5, S8, S9 | API: `sendToBusiness`, el aviso al crear el pedido, specs | `feat(api): the team is told about the new order` |
| T5 | S6 | web: el interruptor de notificaciones del negocio en el panel | `feat(web): the panel turns the notifications of the team on` |
| T6 | S1-S9 | verificación (jest, tsc, typecheck, build, e2e, manual) | `docs(odd): close the push to the team` |

## Log

- **L1** (2026-11-24, usuario): "considerarias necesarios los websockets/socketio? pienso que podriamos seguir con pooling de 30 seg por ahora, lo que si quisiera que armes un plan para le hueco de el negocio recibe el aviso de pedido nuevo." — se acuerda seguir con polling; el plan tiene dos fases.
- **L2** (2026-11-24, decisiones del usuario): alcance = Fase 1 solamente en esa ronda, destinatarios = todo el equipo del negocio, acompañamiento = toast + notificación del navegador + sonido.
- **L3** (2026-11-24, Fase 1 entregada): `aviso-pedido-nuevo` cerrada y verificada (`36648ad`, `7fe75dc`, `f8fff70`, `e481a3a`): 57 suites / 714 tests, e2e 15/15 y el aviso visto en el navegador.
- **L4** (2026-11-24, usuario): "dale seguimos" — se sigue con la **Fase 2**: el push al equipo con el panel cerrado.
- **L5** (2026-11-24, diseño): la tabla `push_subscriptions` hoy es **anónima y por dispositivo**: no puede decir "este dispositivo es de un empleado de este negocio", así que el aviso del negocio necesita atar la suscripción al usuario. La atadura no rompe al comprador: la fila guarda el `role`, y el aviso del negocio sólo alcanza a OWNER y EMPLOYEE (S7). El comprador comparte `businessId` con el dueño, así que el filtro por rol **no es opcional**.
- **L6** (2026-11-24, diseño): el **doble aviso**. El panel ya avisa (Fase 1) y el push también: sin más, el dueño con el panel abierto oye los dos. La salida: el polling del panel marca el dispositivo como **presente** (el `X-Device-Id` que el cliente ya manda), y el push del negocio se salta los dispositivos presentes (S4). La presencia vive en memoria: es un dato de segundos, no un estado que haya que guardar.
- **L7** (2026-11-24, diseño): la suscripción se ata **en el momento de suscribirse**, no en el de recibir el push: si se atara al vuelo, haría falta una sesión en cada envío y el navegador no la manda sola. Para eso el interruptor del panel **reafirma** la suscripción cuando el dispositivo ya está suscrito (S6), que es lo que ata la fila al equipo.
- **L8** (2026-11-24, alcance): no se toca el push al comprador ("tu pedido está listo"), que sigue yendo por `buyerDeviceId` y no por rol (S8).
