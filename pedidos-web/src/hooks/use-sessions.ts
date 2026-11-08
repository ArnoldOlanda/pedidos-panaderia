import { useQuery } from '@tanstack/react-query';
import { listSessionsRequest } from '../lib/auth';

/** The sessions of the signed-in user that are still alive. */
export function useSessions() {
  return useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => listSessionsRequest(),
    staleTime: 10_000,
  });
}
