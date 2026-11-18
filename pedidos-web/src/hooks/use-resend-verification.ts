import { useMutation } from '@tanstack/react-query';
import { resendVerificationRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * Asks for the confirmation email to be sent again.
 *
 * The message of the server is the one that is shown: the copy of the
 * resend lives in the API, not here.
 */
export function useResendVerification() {
  return useMutation({
    mutationFn: () => resendVerificationRequest(),
    onSuccess: (message) => {
      toast.success(message || 'Te enviamos un correo nuevo para confirmar tu cuenta');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos reenviar el correo de confirmación' });
    },
  });
}
