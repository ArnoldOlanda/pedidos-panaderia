import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { logoutAllRequest, logoutRequest } from '../lib/auth';
import { toast } from '../lib/toast';

/**
 * Drops the cached data of the person who is leaving, but keeps the auth
 * query: the bootstrap would refetch `/auth/me` and flash the loading
 * screen on every logout.
 */
function forgetUserData(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.removeQueries({
    predicate: (query) =>
      !(query.queryKey[0] === 'auth' && query.queryKey[1] === 'me'),
  });
}

/** Ends the current session. */
export function useLogout() {
  const clear = useAuth((s) => s.clear);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => logoutRequest(),
    // Best-effort: even if the server call fails, the local session is
    // dropped, so the UI reflects the intended logged-out state.
    onSettled: () => {
      clear();
      forgetUserData(queryClient);
      navigate('/login', { replace: true });
      toast.success('Cerraste sesión');
    },
  });
}

/**
 * Ends every session of the user, on every device. The current one is
 * included, so the person ends up on the login page.
 */
export function useLogoutAll() {
  const clear = useAuth((s) => s.clear);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => logoutAllRequest(),
    onSettled: () => {
      clear();
      forgetUserData(queryClient);
      navigate('/login', { replace: true });
      toast.success('Cerramos todas tus sesiones');
    },
  });
}
