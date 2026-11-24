import { NO_PERMISSIONS, useAuth, type AuthPermissions } from '../store/auth';

/**
 * The permissions of the signed-in user, as the server computed them.
 *
 * Outside of a session the answer is "nothing": the UI hides what the API
 * would refuse anyway.
 */
export function usePermissions(): AuthPermissions {
  return useAuth((s) => s.permissions ?? NO_PERMISSIONS);
}

/** Whether the signed-in user may do one specific thing. */
export function useCan(permission: keyof AuthPermissions): boolean {
  return usePermissions()[permission];
}
