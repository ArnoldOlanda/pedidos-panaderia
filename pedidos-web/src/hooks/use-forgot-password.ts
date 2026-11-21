import { useMutation } from '@tanstack/react-query';
import { forgotPasswordRequest } from '../lib/auth';

/**
 * Asks for the reset link. The answer is always the same, so the screen
 * shows the generic confirmation and never reveals whether the account
 * exists.
 */
export function useForgotPassword() {
  return useMutation({
    mutationFn: ({ email }: { email: string }) => forgotPasswordRequest(email),
  });
}
