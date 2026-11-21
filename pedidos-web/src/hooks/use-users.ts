import { useQuery } from '@tanstack/react-query';
import { listUsers } from '../lib/users';

/**
 * The team of the business, as the panel of the owner shows it.
 *
 * Only the owner asks for it: the endpoint is his, and the screen is
 * behind the same permission.
 */
export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: listUsers,
    staleTime: 15_000,
  });
}
