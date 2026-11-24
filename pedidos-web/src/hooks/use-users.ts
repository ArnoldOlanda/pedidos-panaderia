import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUser,
  listUsers,
  sendCredentials,
  setUserPassword,
  updateUser,
  type CreateUserInput,
  type UpdateUserInput,
} from '../lib/users';
import { toast } from '../lib/toast';

export const userKeys = {
  all: ['users'] as const,
};

/**
 * The team of the business, as the panel of the owner shows it.
 *
 * Only the owner asks for it: the endpoint is his, and the screen is
 * behind the same permission.
 */
export function useUsers() {
  return useQuery({
    queryKey: userKeys.all,
    queryFn: listUsers,
    staleTime: 15_000,
  });
}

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
      void qc.invalidateQueries({ queryKey: userKeys.all });
      toast.success(`Creamos la cuenta de ${result.user.name}`);
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear la cuenta' });
    },
  });
}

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
      void qc.invalidateQueries({ queryKey: userKeys.all });
      toast.success('Cuenta actualizada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar la cuenta' });
    },
  });
}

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
      void qc.invalidateQueries({ queryKey: userKeys.all });
      toast.success('Le enviamos las credenciales por correo');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos enviar las credenciales' });
    },
  });
}

/**
 * Sets the password of a member of the team.
 *
 * The owner writes it or lets the server generate one. The answer carries
 * the password, once: the screen shows it so it can be handed over.
 */
export function useSetUserPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      password?: string;
      sendEmail?: boolean;
    }) => setUserPassword(input.id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos cambiar la contraseña' });
    },
  });
}
