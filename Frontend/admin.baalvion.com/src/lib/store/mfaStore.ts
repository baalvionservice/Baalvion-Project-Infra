import { create } from 'zustand';
import type { MfaChallenge } from '@/lib/types/auth.types';

/**
 * The unfinished sign-in, between the password step and the second step. Memory only: the
 * challenge token must not appear in the address bar, history or server logs, and a reload
 * simply starts sign-in again.
 */
export const useMfaStore = create<{ pending: MfaChallenge | null; setPending: (p: MfaChallenge | null) => void }>()((set) => ({
  pending: null,
  setPending: (pending) => set({ pending }),
}));
