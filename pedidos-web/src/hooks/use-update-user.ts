import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateUser, type UpdateUserInput } from '../lib/users';
import { toast } from '../lib/toast';

/**
 * Changes a member of the team: the name, the role, the contact or the
 * state of the account.
 */
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) =>
      updateUser(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      toast.success('Cuenta actualizada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar la cuenta' });
    },
  });
}
