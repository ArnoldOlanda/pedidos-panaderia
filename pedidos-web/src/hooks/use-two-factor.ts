import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  disableTwoFactorRequest,
  enableTwoFactorRequest,
  setupTwoFactorRequest,
  twoFactorStatusRequest,
} from '../lib/auth';
import { toast } from '../lib/toast';
import { authKeys } from './use-auth';

/** Whether the account has the second factor active. */
export function useTwoFactorStatus() {
  return useQuery({
    queryKey: authKeys.twoFactor,
    queryFn: () => twoFactorStatusRequest(),
    staleTime: 10_000,
  });
}

/**
 * Starts the enrollment of the authenticator app.
 *
 * The secret comes back once: the screen shows it (and its QR) and the
 * person confirms with the code of the app.
 */
export function useSetupTwoFactor() {
  return useMutation({
    mutationFn: () => setupTwoFactorRequest(),
    onSuccess: () => {
      toast.success('Ahora vincula tu app y confirma el código');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos iniciar la configuración' });
    },
  });
}

/**
 * Confirms the enrollment: the second factor becomes active.
 *
 * The password travels with the code: the server asks for it so that a
 * hijacked session cannot activate a secret that only the attacker knows.
 */
export function useEnableTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, password }: { code: string; password: string }) =>
      enableTwoFactorRequest(code, password),
    onSuccess: () => {
      // The cache is updated right away so the screen does not show the
      // "desactivada" state for a moment after the activation.
      queryClient.setQueryData(authKeys.twoFactor, true);
      void queryClient.invalidateQueries({ queryKey: authKeys.twoFactor });
      toast.success('Activaste la verificación en dos pasos');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos activar la verificación' });
    },
  });
}

/** Turns the second factor off. The password is required. */
export function useDisableTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => disableTwoFactorRequest(password),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.twoFactor, false);
      void queryClient.invalidateQueries({ queryKey: authKeys.twoFactor });
      toast.success('Desactivaste la verificación en dos pasos');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos desactivar la verificación' });
    },
  });
}
