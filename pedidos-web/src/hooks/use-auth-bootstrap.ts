import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import type { AuthContext } from '../store/auth';

function isAuthError(err: unknown): boolean {
  if (err instanceof AxiosError) return err.response?.status === 401;
  return false;
}

export function useAuthBootstrap() {
  const setContext = useAuth((s) => s.setContext);
  const setStatus = useAuth((s) => s.setStatus);
  const query = useQuery({
    queryKey: ['auth', 'me'],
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
