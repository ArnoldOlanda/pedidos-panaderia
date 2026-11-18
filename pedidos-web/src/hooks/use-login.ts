import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth, type AuthContext } from '../store/auth';
import { loginRequest, meRequest, verifyTwoFactorRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * The login of the SPA, in two steps when the account has a second factor.
 *
 * The first step sends the credentials. If the server answers that the
 * second factor is pending, the session is not open yet: the challenge token
 * is kept in React state and the second step sends the code of the
 * authenticator app, which is the call that opens the session.
 */
export function useLogin() {
  const setContext = useAuth((s) => s.setContext);
  const setStatus = useAuth((s) => s.setStatus);
  const navigate = useNavigate();
  const [challengeToken, setChallengeToken] = useState<string | null>(null);

  const openSession = (context: AuthContext) => {
    setContext(context);
    navigate(
      context.permissions.canPublishProducts ? '/vendor/products' : '/catalog',
      { replace: true },
    );
    toast.success('Sesión iniciada');
  };

  const login = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      const result = await loginRequest(email, password);
      if (result.mfaRequired && result.challengeToken) {
        return { step: 'code' as const, challengeToken: result.challengeToken };
      }
      // The login answer carries the user but not the permissions: the
      // context is asked for right away, so the UI decides with what the
      // server allows.
      return { step: 'session' as const, context: await meRequest() };
    },
    onMutate: () => setStatus('loading'),
    onSuccess: (result) => {
      if (result.step === 'code') {
        // The password was right, the code is still missing: there is no
        // session, so the app stays in the "not signed in" state.
        setChallengeToken(result.challengeToken);
        setStatus('unauthenticated');
        return;
      }
      openSession(result.context);
    },
    onError: () => {
      setStatus('unauthenticated');
    },
  });

  const verify = useMutation({
    mutationFn: async (code: string) => {
      if (!challengeToken) {
        throw new Error('La verificación venció. Ingresa de nuevo.');
      }
      await verifyTwoFactorRequest(challengeToken, code);
      return meRequest();
    },
    onSuccess: (context) => {
      setChallengeToken(null);
      openSession(context);
    },
    onError: () => {
      // A wrong code is not a lost session: the person stays on the code
      // step and can try again.
      setStatus('unauthenticated');
    },
  });

  const reset = () => {
    setChallengeToken(null);
    setStatus('unauthenticated');
    login.reset();
    verify.reset();
  };

  return { login, verify, challengeToken, reset };
}
