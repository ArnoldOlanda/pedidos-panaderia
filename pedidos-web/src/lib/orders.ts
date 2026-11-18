import { api } from './api';

export interface OrderProductSummary {
  id: string;
  name: string;
  price: number;
  availableDate: string;
  closesAt: string;
  closed: boolean;
}

/**
 * An order as the API returns it.
 *
 * The buyer data is a snapshot: it is what the buyer wrote on the day of the
 * order, so the business still sees it even if the buyer changes their
 * address later or deletes their account. The DNI and the "carrera" are gone
 * (they are meaningless in a business); the historical orders that still
 * carry them simply come back without those fields.
 */
export interface Order {
  id: string;
  productId: string;
  /** The account that placed the order. `null` in the historical orders. */
  buyerId: string | null;
  buyerName: string;
  buyerPhone: string | null;
  buyerAddress: string | null;
  buyerNote: string | null;
  buyerDeviceId: string | null;
  quantity: number;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  createdAt: string;
  product: OrderProductSummary;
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
  address: string;
  note?: string;
  buyerDeviceId: string;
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
