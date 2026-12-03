'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';
import { useMfaStore } from '@/lib/store/mfaStore';
import { isMfaChallenge } from '@/lib/types/auth.types';
import type { LoginPayload, LoginResponse, MfaChallenge, MfaVerifyPayload } from '@/lib/types/auth.types';

export const useAuth = () => {
  const store = useAuthStore();
  const router = useRouter();
  const queryClient = useQueryClient();

  const finishSignIn = ({ user, org, accessToken, expiresIn }: LoginResponse) => {
    store.setAuth(user, accessToken, expiresIn, org);
    router.replace('/welcome');
  };

  const loginMutation = useMutation({
    mutationFn: (payload: LoginPayload) => authApi.login(payload),
    onSuccess: ({ data }) => {
      if (isMfaChallenge(data.data)) {
        useMfaStore.getState().setPending(data.data);
        router.push('/mfa');
        return;
      }
      finishSignIn(data.data);
    },
    onError: (err: { message: string }) => {
      toast.error(err.message || 'Login failed');
    },
  });

  const mfaMutation = useMutation({
    mutationFn: ({ mfaStep, ...payload }: MfaVerifyPayload & Pick<MfaChallenge, 'mfaStep'>) =>
      mfaStep === 'enroll' ? authApi.mfaEnroll(payload) : authApi.mfaChallenge(payload),
    onSuccess: ({ data }) => {
      useMfaStore.getState().setPending(null);
      finishSignIn(data.data);
    },
    onError: (err: { message: string; code?: string }) => {
      toast.error(err.message || 'MFA verification failed');
      // The challenge is gone: only a fresh password sign-in can start another.
      if (err.code === 'MFA_CHALLENGE_EXPIRED' || err.code === 'MFA_LOCKED') {
        useMfaStore.getState().setPending(null);
        router.replace('/login');
      }
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => authApi.logout(),
    onSettled: () => {
      store.logout();
      queryClient.clear();
      router.replace('/login');
    },
  });

  const logout = useCallback(() => logoutMutation.mutate(), [logoutMutation]);

  return {
    user: store.user,
    currentOrg: store.currentOrg,
    orgs: store.orgs,
    isAuthenticated: store.isAuthenticated(),
    isHydrated: store.isHydrated,
    login: loginMutation.mutate,
    loginAsync: loginMutation.mutateAsync,
    verifyMfa: mfaMutation.mutate,
    logout,
    isLoggingIn: loginMutation.isPending,
    isVerifyingMfa: mfaMutation.isPending,
    isLoggingOut: logoutMutation.isPending,
  };
};

export const useCurrentUser = () => {
  const { user } = useAuthStore();
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => authApi.me().then((r) => r.data.data),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
};
