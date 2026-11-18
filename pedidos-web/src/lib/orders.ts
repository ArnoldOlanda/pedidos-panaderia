import { api } from './api';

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
 * An order as the API returns it.
 *
 * The buyer data is a snapshot: it is what the buyer wrote on the day of the
 * order, so the business still sees it even if the buyer changes their
 * address later or deletes their account. The DNI and the "carrera" are gone
 * (they are meaningless in a business); the historical orders that still
 * carry them simply come back without those fields.
 *
 * The price of the order is a snapshot too: `unitPrice` is the unit price
 * that was charged and `productName` is the name the product had on that
 * day. The catalog can change its price afterwards; the order does not.
 */
export interface Order {
  id: string;
  productId: string;
  /** The unit price charged: the snapshot of the catalog price of the day. */
  unitPrice: number;
  /** The name of the product the day it was ordered. */
  productName: string;
  /** The account that placed the order. `null` in the historical orders. */
  buyerId: string | null;
  buyerName: string;
  buyerPhone: string | null;
  buyerAddress: string | null;
  buyerNote: string | null;
  buyerDeviceId: string | null;
  quantity: number;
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
  productId: string;
  quantity: number;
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

export async function listOrdersByProduct(productId: string): Promise<Order[]> {
  const { data } = await api.get<Order[]>(`/orders/by-product/${productId}`);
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
