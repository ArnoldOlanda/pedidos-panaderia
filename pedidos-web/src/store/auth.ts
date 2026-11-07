import { create } from 'zustand';

// The three roles of the small-business model. `OWNER` and `EMPLOYEE` are
// staff: they publish products and manage orders. `BUYER` is a customer.
export type AuthUserRole = 'OWNER' | 'EMPLOYEE' | 'BUYER';

export const isStaff = (role: string | null | undefined): boolean =>
  role === 'OWNER' || role === 'EMPLOYEE';

export type AuthUser = { id: string; name: string; role: AuthUserRole };
export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: AuthUser | null;
  status: AuthStatus;
  setUser: (user: AuthUser | null) => void;
  setStatus: (status: AuthStatus) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  setUser: (user) => set({ user, status: user ? 'authenticated' : 'unauthenticated' }),
  setStatus: (status) => set({ status }),
  clear: () => set({ user: null, status: 'unauthenticated' }),
}));