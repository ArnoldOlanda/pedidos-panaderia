import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { NO_PERMISSIONS, useAuth, type AuthContext } from '../store/auth';
import { meRequest, registerRequest, type RegisterInput } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * The registration of a buyer.
 *
 * The server opens the session with the registration, so the context is
 * asked for right away: the app then behaves as with any other signed-in
 * person. The buyer still has to confirm the email before ordering, which is
 * why the toast says that a confirmation email was sent.
 */
export function useRegister() {
  const setContext = useAuth((s) => s.setContext);
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (input: RegisterInput): Promise<AuthContext> => {
      const { user } = await registerRequest(input);
      try {
        // The session is already open: the context brings the user and the
        // permissions, which is what the UI decides with.
        return await meRequest();
      } catch {
        // The session is open even when the context cannot be read right
        // now: the account was created, so the person is signed in with a
        // brand new (and therefore unverified) account.
        return {
          user: { ...user, emailVerified: false },
          business: null,
          permissions: NO_PERMISSIONS,
        };
      }
    },
    onSuccess: (context) => {
      setContext(context);
      toast.success('Te enviamos un correo para confirmar tu cuenta');
      navigate('/catalog', { replace: true });
    },
  });
}
