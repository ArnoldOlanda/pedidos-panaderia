import { api, toApiError } from './api';

/**
 * Where the order is delivered.
 *
 * It is an axis of its own: `PICKUP` (recojo en tienda) and `DELIVERY` (a
 * domicilio) are ways of delivering, never ways of paying.
 */
export type OrderDeliveryChannel = 'DELIVERY' | 'PICKUP';

/**
 * How the order is paid.
 *
 * `YAPE` is a way of paying (like cash), never a way of delivering: the
 * business confirms the payment by hand.
 */
export type OrderPaymentMethod = 'YAPE' | 'CASH';

/** What the business knows about the payment of the order. */
export type OrderPaymentStatus = 'PENDING' | 'PAID';

/**
 * A line of an order.
 *
 * The price is a snapshot: `unitPrice` is the unit price that was charged
 * and `productName` is the name the product had on that day. The catalog can
 * change its price afterwards; the order does not.
 */
export interface OrderItem {
  id: string;
  productId: string;
  /** The name of the product the day it was ordered. */
  productName: string;
  /** How many units of the product were ordered. */
  quantity: number;
  /** The unit price charged: the snapshot of the catalog price of the day. */
  unitPrice: number;
}

/**
 * An order as the API returns it.
 *
 * An order is a purchase: the header says who bought it and how it is
 * delivered and paid, and the `items` say what was bought. The buyer data is
 * a snapshot: it is what the buyer wrote on the day of the order, so the
 * business still sees it even if the buyer changes their address later or
 * deletes their account.
 *
 * The total is derived from the lines by the server: it is never a column of
 * the order, because a column that holds the total ends up lying.
 */
export interface Order {
  id: string;
  /** The business that sells the products of the order. */
  businessId: string;
  /** The account that placed the order. `null` in the historical orders. */
  buyerId: string | null;
  buyerName: string;
  buyerPhone: string | null;
  buyerAddress: string | null;
  buyerNote: string | null;
  buyerDeviceId: string | null;
  /** The lines of the order: one per product of the cart. */
  items: OrderItem[];
  /** The total of the order, calculated by the server from its lines. */
  total: number;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  /** Where the order is delivered. */
  deliveryChannel: OrderDeliveryChannel;
  /** How the buyer declared to pay. */
  paymentMethod: OrderPaymentMethod;
  /** What the business knows about the payment. */
  paymentStatus: OrderPaymentStatus;
  /** When the payment was confirmed. Sealed by the server. */
  paidAt: string | null;
  createdAt: string;
}

/**
 * What the buyer writes when they place an order.
 *
 * The values travel as they were typed: the order is a record of what was
 * asked for at that moment, not of the profile of the buyer.
 */
export interface PlaceOrderInput {
  /** The lines of the cart: the order is the whole cart, not one product. */
  items: { productId: string; quantity: number }[];
  name: string;
  phone: string;
  /** Only the delivery needs an address: a pickup in the store goes without it. */
  address?: string;
  note?: string;
  buyerDeviceId: string;
  /** Where the order is delivered. The server defaults to `DELIVERY`. */
  deliveryChannel?: OrderDeliveryChannel;
  /** How the buyer pays. The server defaults to `CASH`. */
  paymentMethod?: OrderPaymentMethod;
}

/**
 * An order as the alert of a new order reads it.
 *
 * It is light on purpose: the alert says who bought and how much, and it
 * asks for these orders every few seconds. The address, the note and the
 * lines stay in the board, where somebody is reading them.
 */
export interface RecentOrder {
  id: string;
  buyerName: string;
  buyerPhone: string | null;
  total: number;
  status: Order['status'];
  deliveryChannel: OrderDeliveryChannel;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  createdAt: string;
}

/**
 * The orders of the business that appeared after a moment.
 *
 * It has no filters: a new order is found even when the board is narrowed
 * by state, payment, channel or dates.
 */
export async function listRecentBusinessOrdersRequest(
  since: string,
): Promise<RecentOrder[]> {
  const { data } = await api.get<RecentOrder[]>('/orders/business/recent', {
    params: { since },
  });
  return data;
}

/**
 * The filters of the board of the business.
 *
 * Every one of them is optional: an empty filter is the whole board.
 */
export interface BusinessOrderFilters {
  /** The preparation/delivery state of the order. */
  status?: Order['status'];
  /** What the business knows about the payment. */
  paymentStatus?: OrderPaymentStatus;
  /** Where the order is delivered. */
  deliveryChannel?: OrderDeliveryChannel;
  /** The oldest day of the board (inclusive), as `YYYY-MM-DD`. */
  from?: string;
  /** The newest day of the board (inclusive), as `YYYY-MM-DD`. */
  to?: string;
}

/**
 * The orders of the signed-in buyer.
 *
 * There is no public lookup anymore: nobody sees the orders of somebody
 * else, with a session or without one.
 */
export async function listMyOrdersRequest(): Promise<Order[]> {
  const { data } = await api.get<Order[]>('/orders/mine');
  return data;
}

export async function placeOrder(input: PlaceOrderInput): Promise<Order> {
  const { data } = await api.post<Order>('/orders', input);
  return data;
}

export async function updateOrderStatus(
  orderId: string,
  status: 'LISTO' | 'ENTREGADO',
): Promise<Order> {
  const { data } = await api.patch<Order>(`/orders/${orderId}/status`, { status });
  return data;
}

/**
 * The board of the business: every order of the business, newest first.
 *
 * The filters are optional; an empty filter is the whole board.
 */
export async function listBusinessOrdersRequest(
  filters: BusinessOrderFilters = {},
): Promise<Order[]> {
  const { data } = await api.get<Order[]>('/orders/business', { params: filters });
  return data;
}

/**
 * The payment of an order, confirmed by the business.
 *
 * There is no integration with a payment provider: the person who saw the
 * money arrive marks the order as paid. The moment is sealed by the server.
 */
export async function updateOrderPayment(
  orderId: string,
  paymentStatus: OrderPaymentStatus,
): Promise<Order> {
  const { data } = await api.patch<Order>(`/orders/${orderId}/payment`, {
    paymentStatus,
  });
  return data;
}

/**
 * The message of an error of the API, in one line.
 *
 * The validation of the server answers with a list of messages; the one that
 * matters is the first. When the error has no usable message, the fallback
 * is what the caller says.
 */
export function orderErrorMessage(err: unknown, fallback: string): string {
  const raw = (toApiError(err) as { message?: unknown }).message;
  const messages = Array.isArray(raw) ? raw : [raw];
  for (const message of messages) {
    if (typeof message !== 'string') continue;
    const text = message.trim();
    if (text.length === 0) continue;
    // The pipe prefixes the message of a nested field with its path
    // (`items.0.…`, or `items.…` when the whole array is wrong): the buyer
    // reads a sentence, not a path.
    return text.replace(/^items(\.\d+)?\./, '');
  }
  return fallback;
}
