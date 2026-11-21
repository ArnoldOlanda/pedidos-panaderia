import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../store/auth';
import { meRequest, verifyEmailRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * Confirms the email of the signed-in account.
 *
 * After the confirmation the context is asked for again: the account is now
 * verified, and the UI (the notice of the layout, the order form) has to
 * know it.
 */
export function useVerifyEmail() {
  const setContext = useAuth((s) => s.setContext);

  return useMutation({
    mutationFn: async (token: string) => {
      await verifyEmailRequest(token);
      return meRequest();
    },
    onSuccess: (context) => {
      setContext(context);
      toast.success('Confirmamos tu correo');
    },
  });
}
