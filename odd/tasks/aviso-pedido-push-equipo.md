# Feature: aviso-pedido-push-equipo

**Objetivo**: que el equipo del negocio reciba el aviso de un pedido nuevo **aunque no tenga el panel abierto** (push Web Push a sus dispositivos), sin duplicar el aviso que ya da el panel (Fase 1, `aviso-pedido-nuevo`).

**Rama**: `feat/aviso-pedido-push-equipo`, apilada sobre `feat/aviso-pedido-nuevo` (`e481a3a`), que a su vez está sobre `main` (`7bf0f40`).

**Mergeada a `main`** el 2026-11-24 (`141a485`, `--no-ff`), encima del merge de la Fase 1 (`5d9fad0`). **Sin push, sin deploy**: el push sigue esperando las variables de Railway.

**Alcance decidido por el usuario (2026-11-24)**: Fase 2 del plan "el negocio recibe el aviso de pedido nuevo".
- **Fase 1** (ya entregada en `aviso-pedido-nuevo`): aviso con el panel abierto (toast + notificación + sonido).
- **Fase 2** (esta feature): push al equipo con el panel cerrado.
- **Queda fuera**: websockets/SSE (el usuario decidió seguir con polling), aviso de pago confirmado, correo de pedido, push a compradores distintos del que ya existe ("tu pedido está listo").

## Specs

- **S1**: la suscripción de push de una persona del equipo queda **atada a su usuario y a su negocio**: la fila de `push_subscriptions` guarda `userId`, `businessId` y `role`. La suscripción de un visitante sin sesión sigue siendo anónima y sigue funcionando como hoy.
- **S2**: `push_subscriptions` gana tres columnas nullable (`userId`, `businessId`, `role`) y un índice por `businessId`; la migración no borra ni reescribe filas.
- **S3**: cuando entra un pedido, la API manda un push **"Nuevo pedido"** a los dispositivos del equipo del negocio, con el nombre de quien compró y el total.
- **S4**: el push **no** se manda a un dispositivo que está mirando el panel: ese dispositivo ya vio el aviso de la Fase 1 y no debe oírlo dos veces. La presencia se guarda **por negocio y por dispositivo**: el panel de un negocio no tapa el push de otro.
- **S5**: un push que falla **nunca** rompe el pedido: el error se loguea y el pedido queda igual. El aviso **no se espera**: el comprador no espera al servicio de push.
- **S6**: el panel tiene un interruptor para activar y desactivar las notificaciones del negocio, y avisa de los navegadores que no las delivers (Brave, Opera).
- **S7**: el comprador **no** recibe los avisos del negocio: el push del negocio sólo alcanza las suscripciones cuya **cuenta** está activa, tiene rol OWNER o EMPLOYEE y pertenece a ese negocio. El rol de la fila es sólo una foto del momento de la suscripción: la verdad está en `users`.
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
| T1 | — | tracker | `a097aa3` (`docs(odd): track the push to the team`) |
| T2 | S1, S2, S7 | API: migración, entidad, servicio de suscripciones, guard opcional, `GET /push/mine` | `6f25aa6` + `fix(api)` (la atadura se revalida contra `users`) |
| T3 | S4 | API: presencia del dispositivo (en memoria, por negocio) + la marcación en el polling del panel | `6f25aa6` + `fix(api)` (la presencia gana el ámbito del negocio) |
| T4 | S3, S5, S8, S9 | API: `sendToBusiness`, el aviso al crear el pedido, specs | `6f25aa6` + `45b3d2f` (la notificación abre el tablero) |
| T5 | S6 | web: el interruptor de notificaciones del negocio en el panel | `a491504` (`feat(web): the panel turns the notifications of the team on`) |
| T6 | S1-S9 | verificación (jest, tsc, typecheck, build, e2e, manual) | este commit |

## Log

- **L1** (2026-11-24, usuario): "considerarias necesarios los websockets/socketio? pienso que podriamos seguir con pooling de 30 seg por ahora, lo que si quisiera que armes un plan para le hueco de el negocio recibe el aviso de pedido nuevo." — se acuerda seguir con polling; el plan tiene dos fases.
- **L2** (2026-11-24, decisiones del usuario): alcance = Fase 1 solamente en esa ronda, destinatarios = todo el equipo del negocio, acompañamiento = toast + notificación del navegador + sonido.
- **L3** (2026-11-24, Fase 1 entregada): `aviso-pedido-nuevo` cerrada y verificada (`36648ad`, `7fe75dc`, `f8fff70`, `e481a3a`): 57 suites / 714 tests, e2e 15/15 y el aviso visto en el navegador.
- **L4** (2026-11-24, usuario): "dale seguimos" — se sigue con la **Fase 2**: el push al equipo con el panel cerrado.
- **L5** (2026-11-24, diseño): la tabla `push_subscriptions` hoy es **anónima y por dispositivo**: no puede decir "este dispositivo es de un empleado de este negocio", así que el aviso del negocio necesita atar la suscripción al usuario. La atadura no rompe al comprador: la fila guarda el `role`, y el aviso del negocio sólo alcanza a OWNER y EMPLOYEE (S7). El comprador comparte `businessId` con el dueño, así que el filtro por rol **no es opcional**.
- **L6** (2026-11-24, diseño): el **doble aviso**. El panel ya avisa (Fase 1) y el push también: sin más, el dueño con el panel abierto oye los dos. La salida: el polling del panel marca el dispositivo como **presente** (el `X-Device-Id` que el cliente ya manda), y el push del negocio se salta los dispositivos presentes (S4). La presencia vive en memoria: es un dato de segundos, no un estado que haya que guardar.
- **L7** (2026-11-24, diseño): la suscripción se ata **en el momento de suscribirse**, no en el de recibir el push: si se atara al vuelo, haría falta una sesión en cada envío y el navegador no la manda sola. Para eso el interruptor del panel **reafirma** la suscripción cuando el dispositivo ya está suscrito (S6), que es lo que ata la fila al equipo.
- **L8** (2026-11-24, alcance): no se toca el push al comprador ("tu pedido está listo"), que sigue yendo por `buyerDeviceId` y no por rol (S8).
- **L9** (2026-11-24, refinamiento del padre): el aviso **no se espera** (`void this.notifyBusiness(view)`): el comprador no puede quedar esperando al servicio de push, y un servicio de push que se cuelga no puede colgar el pedido. El aviso se dispara después del commit de la transacción, así que el pedido ya está escrito cuando sale. La prueba del servicio cubre las dos cosas: el pedido se responde sin esperar al push, y un push que falla sólo deja un error en el log.
- **L10** (2026-11-24, interpretación de la atadura): una suscripción **sin sesión deja la fila anónima**, aunque la fila estuviera atada antes (la atadura anterior se suelta). Motivo: en el mostrador de una pastelería el navegador es compartido; un cliente que active las notificaciones no debe dejar al equipo sin su push, y un cliente no debe recibir los avisos del negocio. El panel muestra el estado (la suscripción del equipo aparece atada o no), así que el equipo puede volver a activarla de un clic.
- **L11** (2026-11-24, cierre): jest **58 suites / 745 pruebas** verdes, `tsc --noEmit` sin errores, `typecheck` y `build` del web en verde. El e2e (`pedidos-api/.atl/e2e-aviso-push.mjs`) dio **20/20 comprobaciones OK**: la suscripción del equipo queda atada al usuario, al negocio y al rol; la de un visitante sin sesión queda anónima; `GET /push/mine` dice a quién pertenece; el panel abierto marca su dispositivo como presente; el push llega al dispositivo del equipo que **no** está mirando y **no** al que está mirando; la suscripción anónima no se toca; y el test no deja pedidos, productos, insumos, suscripciones ni usuarios atrás. La verificación manual en navegador (brave headless con CDP) vio en el panel el botón "Activar avisos de pedidos" junto al del sonido, y el aviso de la Fase 1 siguió funcionando ("Nuevo pedido de Ana Prueba Push").
- **L12** (2026-11-24, observaciones que quedan abiertas): (a) `POST /push/subscribe` lee el `deviceId` del **cuerpo**, pero su mensaje de error dice "X-Device-Id header is required": es un mensaje previo, equivocado, que no se tocó en esta feature; (b) la presencia vive en la **memoria de un proceso**: con más de una instancia de API, un dispositivo presente en una instancia puede recibir el push de otra (la app corre en un solo servicio, así que no aplica hoy); (c) el push del negocio no se probó contra un servicio de push real: el e2e usa endpoints falsos de FCM, que responden 410 y dejan ver en la base a quién se intentó avisar.
- **L13** (2026-11-24, refinamiento del padre): la notificación del equipo **abre el tablero** (`url: '/admin/orders'`): el service worker ya sabe usar la `url` del payload, y la persona que oye el aviso trabaja en el panel, no en la vista pública.
- **L14** (2026-11-24, frontera de porción): la base de la feature es `feat/aviso-pedido-nuevo` (`e481a3a`), que a su vez está sobre `main` (`7bf0f40`); el diff acumulado contra `origin/main` no es de esta feature (main ya estaba 126 commits adelante sin pushear). Los commits de esta feature son cuatro: `a097aa3` (tracker), `6f25aa6` (API), `a491504` (web) y `45b3d2f` (la notificación abre el tablero).
- **L15** (2026-11-24, verificación independiente y sus hallazgos): una verificación independiente (de sólo lectura, con SQL real contra la base de desarrollo y pruebas propias) **no delivering la feature tal como estaba**: encontró un hallazgo bloqueante de datos y cuatro avisos. (a) **H1**: el `role` de la fila era una foto del momento de la suscripción y nunca se revalidaba contra `users` → un empleado **desactivado** por el dueño seguía recibiendo los pushes con el nombre del cliente y el total, indefinidamente, y un comprador que usaba el navegador de un dueño atado como OWNER recibía los avisos del negocio; **corregido**: `listForBusiness` ya no confía en el rol de la fila, carga las cuentas y sólo deja pasar a las que están **activas**, con rol **OWNER/EMPLOYEE** y del **mismo negocio** (el buyer comparte `businessId` con el dueño, así que el rol es lo que los separa). (b) La presencia no tenía ámbito de negocio → ahora se indexa por `negocio::dispositivo`. (c) La entidad no declaraba el índice ni las FK que creó la migración (un `migration:generate` futuro propondría borrarlos) → ahora los declara. (d) No había spec de la migración → ahora hay uno, como los otros cinco del repo. (e) `GET /push/mine` devolvía el `userId` de la cuenta atada: ya no viaja (el web no lo usaba). Tras los arreglos: jest **59 suites / 759 pruebas** verdes, `tsc --noEmit` sin errores, y el e2e **27/27** (incluye los casos nuevos: la suscripción de un **comprador con sesión** y la de un **empleado desactivado** no se tocan).
- **L16** (2026-11-24, riesgos residuales que quedan anotados): (a) el push del negocio es **por dispositivo**: una fila atada a un dueño activo sigue sonando en ese navegador aunque después lo use un comprador que no vuelve a suscribirse — es una límite del push por navegador, no de la aplicación (la atadura por cuenta está cerrada; la atadura por navegador no se puede hacer con Web Push); (b) `GET /push/mine` sigue sin sesión: quien conozca un `X-Device-Id` puede leer el endpoint y las claves de ese dispositivo — es un agujero **previo** a esta feature (devolvía el endpoint, que es el secreto del push) y sólo se dejó de ampliar; (c) `web-push` no tiene timeout: un servicio de push colgado deja una promesa pendiente por pedido (no bloquea al comprador, que ya tiene su respuesta); (d) la presencia vive en la memoria de un proceso (una sola instancia de API hoy); (e) el repo usa **TypeORM 1.1.1**, cuya API difiere de la 0.3: `JoinColumnOptions` llama `foreignKeyConstraintName` a lo que en 0.3 era `foreignKeyName`.
