import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { loginRequest, meRequest } from '../lib/auth';
import { toast } from '../lib/toast';

export function useLogin() {
  const setContext = useAuth((s) => s.setContext);
  const setStatus = useAuth((s) => s.setStatus);
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      await loginRequest(email, password);
      // The login answer carries the user but not the permissions: the
      // context is asked for right away, so the UI decides with what the
      // server allows.
      return meRequest();
    },
    onMutate: () => setStatus('loading'),
    onSuccess: (context) => {
      setContext(context);
      navigate(
        context.permissions.canPublishProducts ? '/vendor/products' : '/catalog',
        { replace: true },
      );
      toast.success('Sesión iniciada');
    },
    onError: () => {
      setStatus('unauthenticated');
    },
  });
}
