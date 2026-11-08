import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { acceptInvitationRequest, meRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * Accepts an invitation: the invited person sets their password and joins
 * the business. The server starts a session with it, so the context is
 * asked for right away.
 */
export function useAcceptInvitation() {
  const setContext = useAuth((s) => s.setContext);
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async ({
      token,
      password,
      name,
    }: {
      token: string;
      password: string;
      name: string;
    }) => {
      await acceptInvitationRequest(token, password, name);
      return meRequest();
    },
    onSuccess: (context) => {
      setContext(context);
      navigate(
        context.permissions.canPublishProducts ? '/vendor/products' : '/catalog',
        { replace: true },
      );
      toast.success('Tu cuenta ya está activa');
    },
  });
}
