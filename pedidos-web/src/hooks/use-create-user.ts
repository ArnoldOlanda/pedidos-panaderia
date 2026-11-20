import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createUser, type CreateUserInput } from '../lib/users';
import { toast } from '../lib/toast';

/**
 * Creates the account of a member of the team.
 *
 * The answer carries the password, once: the screen shows it so the owner
 * can hand it over, and the mail does the same when it was asked for.
 */
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => createUser(input),
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      toast.success(`Creamos la cuenta de ${result.user.name}`);
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear la cuenta' });
    },
  });
}
