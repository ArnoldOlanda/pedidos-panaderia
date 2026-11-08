import { useMutation } from '@tanstack/react-query';
import { createInvitationRequest, type InvitableRole } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * The owner invites somebody to the business. The invited person receives
 * the link by mail and sets their own password through it.
 */
export function useCreateInvitation() {
  return useMutation({
    mutationFn: ({ email, role }: { email: string; role: InvitableRole }) =>
      createInvitationRequest(email, role),
    onSuccess: (invitation) => {
      toast.success(`Enviamos la invitación a ${invitation.email}`);
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos enviar la invitación' });
    },
  });
}
