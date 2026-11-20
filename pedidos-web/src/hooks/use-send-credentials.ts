import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sendCredentials } from '../lib/users';
import { toast } from '../lib/toast';

/**
 * Sends new credentials to a member of the team.
 *
 * The server generates a new password and mails it: the previous one stops
 * working, because only its hash was kept.
 */
export function useSendCredentials() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => sendCredentials(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      toast.success('Le enviamos las credenciales por correo');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos enviar las credenciales' });
    },
  });
}
