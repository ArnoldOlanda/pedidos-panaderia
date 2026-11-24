import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listSessionsRequest, revokeSessionRequest } from '../lib/auth';
import { toast } from '../lib/toast';
import { authKeys } from './use-auth';

/** The sessions of the signed-in user that are still alive. */
export function useSessions() {
  return useQuery({
    queryKey: authKeys.sessions,
    queryFn: () => listSessionsRequest(),
    staleTime: 10_000,
  });
}

/** Revokes one of the sessions of the signed-in user. */
export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string }) => revokeSessionRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions });
      toast.success('La sesión quedó revocada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos revocar la sesión' });
    },
  });
}
