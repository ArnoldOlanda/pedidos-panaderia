import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { meRequest, resetPasswordRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * Sets a new password with the token of the reset link. The server starts
 * a session with it, so the context is asked for right away.
 */
export function useResetPassword() {
  const setContext = useAuth((s) => s.setContext);
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async ({ token, password }: { token: string; password: string }) => {
      await resetPasswordRequest(token, password);
      return meRequest();
    },
    onSuccess: (context) => {
      setContext(context);
      navigate('/catalog', { replace: true });
      toast.success('Tu contraseña ya está actualizada');
    },
  });
}
