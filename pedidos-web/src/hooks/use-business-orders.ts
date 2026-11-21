import { useQuery } from '@tanstack/react-query';
import {
  listBusinessOrdersRequest,
  type BusinessOrderFilters,
} from '../lib/orders';

/**
 * The board of the business: every order of the business, newest first.
 *
 * The board does not hang from a product: the staff of the business see all
 * the orders, and the filters narrow it (state, payment, channel and dates).
 */
export function useBusinessOrders(filters: BusinessOrderFilters) {
  return useQuery({
    queryKey: ['orders', 'business', filters],
    queryFn: () => listBusinessOrdersRequest(filters),
    staleTime: 10_000,
    // The board refreshes on its own: the payment is confirmed by the staff
    // and the buyer watches the state of the order.
    refetchInterval: 30_000,
  });
}
