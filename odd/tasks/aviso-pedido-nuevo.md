# Feature: aviso-pedido-nuevo

**Objetivo**: que el equipo del negocio se entere cuando entra un pedido nuevo, aunque no esté mirando el tablero.

**Rama**: `feat/aviso-pedido-nuevo`, apilada sobre `main` (que ya tiene el merge local de las catorce entregas, `7bf0f40`).

**Alcance decidido por el usuario (2026-11-24)**: Fase 1 del plan "el negocio recibe el aviso de pedido nuevo":
- Fase 1 solamente (aviso con el panel abierto). **Queda fuera**: push al equipo con el panel cerrado (Fase 2), websockets, SSE, aviso de pago confirmado, correo de pedido.
- El aviso le llega a **todo el equipo del negocio** (dueño y empleadas).
- El aviso es **toast + notificación del navegador + sonido**. Sin badge en la sidebar ni en el título de la pestaña.

## Specs

- **S1**: la API expone `GET /orders/business/recent`, sólo para `OWNER` y `EMPLOYEE` (el `BUYER` recibe 403), y devuelve únicamente los pedidos del negocio de la sesión.
- **S2**: el parámetro `since` es opcional y es una fecha ISO 8601; un `since` inválido responde 400 con el mensaje en español.
- **S3**: la respuesta es liviana: `id`, `buyerName`, `buyerPhone`, `total`, `status`, `deliveryChannel`, `paymentMethod`, `paymentStatus`, `createdAt`. No lleva dirección, nota ni líneas del pedido.
- **S4**: `GET /orders/business` (el tablero con sus filtros) no cambia de comportamiento ni de contrato.
- **S5**: el panel avisa cuando entra un pedido nuevo, desde **cualquier** pantalla del panel administrativo (no sólo desde el tablero): toast de sonner, notificación del navegador si el permiso está concedido, y sonido.
- **S6**: la primera carga no dispara avisos por pedidos ya existentes: siembra la marca en silencio.
- **S7**: un mismo pedido nunca dispara dos avisos (dedupe por `id`, persistido).
- **S8**: el sonido se puede silenciar y la elección se conserva al recargar.
- **S9**: el aviso no se dispara para un comprador ni para una sesión sin negocio.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 | — | tracker | `docs(odd): track the new order alert` |
| T2 | S1-S4 | API (`orders`): DTO, servicio, ruta y specs | `feat(api): the recent orders of the business` |
| T3 | S3 | web (`lib/orders`, `hooks/use-orders`) | `feat(web): the client asks for the recent orders` |
| T4 | S5-S9 | web (`hooks/use-order-alert`, `lib/alert-sound`, `layout/admin-layout`) | `feat(web): the panel warns about a new order` |
| T5 | S1-S9 | verificación (jest API, typecheck, build, e2e con curl, manual) | `docs(odd): close the new order alert` |
| T6 | — | README | en T5 |

## Log

- **L1** (2026-11-24, usuario): "no tenemos memorias de engram en el repo? o es que lo hicimos en la carpeta de api?" — el repo no guarda memorias de Engram: viven en `~/.engram/engram.db`; el repo sólo aporta `.git/engram-project-identity.json` y los trackers de `odd/tasks/`.
- **L2** (2026-11-24, usuario): "cual es el estado de las notificaciones de pedidos? tenemos configurado una canal con web sockets o como esta configurado, o tenemos envio de correos?" — no hay websockets; el push es Web Push (VAPID) y sólo se dispara al pasar el pedido a LISTO; el correo (Resend) sólo se usa en auth.
- **L3** (2026-11-24, usuario): "considerarias necesarios los websockets/socketio? pienso que podriamos seguir con pooling de 30 seg por ahora, lo que si quisiera que armes un plan para le hueco de el negocio recibe el aviso de pedido nuevo." — se acuerda seguir con polling; se pide el plan del hueco.
- **L4** (2026-11-24, plan propuesto): dos fases. Fase 1 = aviso en el panel (endpoint liviano de pedidos recientes + hook + toast/notificación/sonido). Fase 2 = push al equipo con el panel cerrado (migración de `push_subscriptions` con `userId`/`businessId`).
- **L5** (2026-11-24, decisiones del usuario): alcance = sólo Fase 1; destinatarios = todo el equipo del negocio; acompañamiento = toast + notificación del navegador + sonido (sin badge).
- **L6** (2026-11-24, decisión de diseño): el aviso no puede depender del tablero filtrado (un pedido nuevo puede no aparecer en la lista filtrada), así que la detección usa un endpoint propio, sin filtros, `GET /orders/business/recent?since=`.
- **L7** (2026-11-24, decisión de diseño): la marca de "hasta dónde vi" y el ids ya vistos se guardan en `localStorage`, por negocio, para que recargar la página no repita avisos ni los pierda.
- **L8** (2026-11-24, bug de zona horaria): el e2e de la alerta destapó que la comparación "createdAt > since" iba cinco horas desviada — la columna "orders"."createdAt" es un "timestamp without time zone" que guarda el momento en UTC, pero TypeORM lo escribe, lo lee y lo parametriza con la zona horaria del servidor (America/Lima, -05:00), así que el pedido de la mañana respondía como si hubiera llegado en la tarde; se corrigió en el servicio comparando con `MoreThan(utcNaive(since))` (el momento escrito como texto UTC, p. ej. "2026-01-01 10:00:00.000") y respondiendo `createdAt` con `utcInstant(order.createdAt)` (el instante real), y las pruebas del servicio se alinearon con esa convención (jest del módulo de orders: 2 suites y 73 pruebas; suite completa: 57 suites y 714 pruebas; `tsc --noEmit` sin errores); el e2e quedó en 14/15 comprobaciones OK porque la API que escucha en el puerto 3000 es el `dist/main.js` compilado a las 11:23, antes del arreglo del servicio (el `dist` no tiene `utcNaive` ni `utcInstant`), de modo que el e2e siguió corriendo la comparación vieja con un `Date` —comprobado contra la base: con el parámetro `Date` la fila cuenta como "mayor" y con el texto UTC no— y hace falta recompilar y reiniciar la API para que el e2e dé 15/15; queda además anotado que el tablero (GET /orders/business) sigue devolviendo la lectura local de la columna, así que el mismo pedido se ve con dos momentos distintos según la ruta.
