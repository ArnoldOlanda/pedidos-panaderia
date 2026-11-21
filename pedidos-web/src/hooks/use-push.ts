import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ensurePushSubscription,
  getBrowserPushSupport,
  getPublicKey,
  listMySubscriptions,
  unsubscribeServer,
} from '../lib/push';
import { toast } from '../lib/toast';

export const pushKeys = {
  all: ['push'] as const,
  publicKey: ['push', 'publicKey'] as const,
  mine: ['push', 'mine'] as const,
};

export function usePushPublicKey() {
  return useQuery({
    queryKey: pushKeys.publicKey,
    queryFn: getPublicKey,
    // The VAPID public key is configured at deploy time and never rotates
    // inside a session. Skip the fetch entirely on browsers that cannot use
    // push (e.g. iOS Safari) so we never even hit the network.
    enabled: getBrowserPushSupport().supported,
    staleTime: 1000 * 60 * 60,
  });
}

export function usePushSubscriptions() {
  return useQuery({
    queryKey: pushKeys.mine,
    queryFn: async () => {
      const subs = await listMySubscriptions();
      console.debug('[push] mine fetched', subs.length, 'subscription(s)');
      return subs;
    },
    // The device-scoped list is only meaningful in browsers that actually
    // support it; otherwise the request would 400 because no subscription
    // could ever exist locally.
    enabled: getBrowserPushSupport().supported,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useSubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ensurePushSubscription,
    onSuccess: (result) => {
      console.debug('[push] subscribe mutation success', result);
      void qc.invalidateQueries({ queryKey: pushKeys.mine });
    },
    onError: (err) => {
      console.error('[push] subscribe mutation failed', err);
      // Surface the browser's actual reason for refusing the subscribe
      // (e.g. NotAllowedError in Brave when Web Push is disabled, or a
      // generic AbortError when the SW is not yet ready). Without this
      // the user sees a silent no-op after the public-key fetch, which
      // is what triggered the bug report that led to this fix.
      toast.error(err, {
        fallback: 'No se pudieron activar las notificaciones',
        hint: 'Verifica los permisos del navegador o prueba con otro',
      });
    },
  });
}

export function useUnsubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (endpoint: string) => unsubscribeServer(endpoint),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: pushKeys.mine });
    },
    onError: (err) => {
      toast.error(err, {
        fallback: 'No se pudo desactivar la suscripción',
      });
    },
  });
}
