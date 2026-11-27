import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useNavigate } from 'react-router-dom';
import { NO_PERMISSIONS, useAuth, type AuthContext } from '../store/auth';
import { api } from '../lib/api';
import { sessionEndedDestination } from '../lib/auth';
import {
  changeOwnPasswordRequest,
  forgotPasswordRequest,
  logoutAllRequest,
  logoutRequest,
  meRequest,
  registerRequest,
  resendVerificationRequest,
  resetPasswordRequest,
  verifyEmailRequest,
  type RegisterInput,
} from '../lib/auth';
import { toast } from '../lib/toast';

export const authKeys = {
  all: ['auth'] as const,
  me: ['auth', 'me'] as const,
  twoFactor: ['auth', 'two-factor'] as const,
};

function isAuthError(err: unknown): boolean {
  if (err instanceof AxiosError) return err.response?.status === 401;
  return false;
}

export function useAuthBootstrap() {
  const setContext = useAuth((s) => s.setContext);
  const setStatus = useAuth((s) => s.setStatus);
  const query = useQuery({
    queryKey: authKeys.me,
    queryFn: ({ signal }) =>
      api
        .get<AuthContext>('/auth/me', { signal })
        .then(({ data }) => data),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const infrastructureError = query.isError && !isAuthError(query.error);
  useEffect(() => {
    if (query.isSuccess && query.data) {
      setContext(query.data);
    } else if (query.isError && isAuthError(query.error)) {
      setStatus('unauthenticated');
    }
    // For non-401 errors, do NOT touch the auth status — AuthBootstrap will
    // surface the retry panel via the infrastructureError flag.
  }, [query.isSuccess, query.isError, query.data, setContext, setStatus]);
  return { ...query, infrastructureError };
}

/**
 * Drops the cached data of the person who is leaving, but keeps the auth
 * query: the bootstrap would refetch `/auth/me` and flash the loading
 * screen on every logout.
 */
function forgetUserData(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.removeQueries({
    predicate: (query) =>
      !(query.queryKey[0] === authKeys.me[0] && query.queryKey[1] === authKeys.me[1]),
  });
}

/** Ends the current session. */
export function useLogout() {
  const endSession = useAuth((s) => s.endSession);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => logoutRequest(),
    // Best-effort: even if the server call fails, the local session is
    // dropped, so the UI reflects the intended logged-out state.
    onSettled: () => {
      // The role is read before the context is dropped: it decides where the
      // person lands. A buyer goes back to the shop, the team to the door.
      const role = useAuth.getState().user?.role ?? null;
      endSession();
      forgetUserData(queryClient);
      const destination = sessionEndedDestination(role, 'closed');
      navigate(destination.to, { replace: true, state: destination.state });
      toast.success('Cerraste sesión');
    },
  });
}

/**
 * Ends every session of the user, on every device. The current one is
 * included, so the person ends up out of the app: a buyer in the shop, the
 * team at the door.
 */
export function useLogoutAll() {
  const endSession = useAuth((s) => s.endSession);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => logoutAllRequest(),
    onSettled: () => {
      const role = useAuth.getState().user?.role ?? null;
      endSession();
      forgetUserData(queryClient);
      const destination = sessionEndedDestination(role, 'closed');
      navigate(destination.to, { replace: true, state: destination.state });
      toast.success('Cerramos todas tus sesiones');
    },
  });
}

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

/**
 * Changes the password of the account that is signed in.
 *
 * The server ends the other sessions (the ones opened with the old
 * password) and keeps the one that is making the change, so the person
 * stays where it is.
 */
export function useChangeOwnPassword() {
  return useMutation({
    mutationFn: ({ newPassword }: { newPassword: string }) =>
      changeOwnPasswordRequest(newPassword),
    onSuccess: () => {
      toast.success('Tu contraseña ya está actualizada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos cambiar tu contraseña' });
    },
  });
}
