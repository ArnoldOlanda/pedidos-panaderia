import { useQuery } from '@tanstack/react-query';
import { listMyOrdersRequest } from '../lib/orders';

/**
 * The orders of the signed-in buyer.
 *
 * The list refreshes on its own: the status of an order changes on the side
 * of the business, without the buyer doing anything.
 */
export function useMyOrders() {
  return useQuery({
    queryKey: ['orders', 'mine'],
    queryFn: listMyOrdersRequest,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}
