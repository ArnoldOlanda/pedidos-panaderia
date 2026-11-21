import { useMutation, useQueryClient } from '@tanstack/react-query';
import { revokeSessionRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/** Revokes one of the sessions of the signed-in user. */
export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string }) => revokeSessionRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      toast.success('La sesión quedó revocada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos revocar la sesión' });
    },
  });
}
