import { useQuery } from '@tanstack/react-query';
import { researchApi } from '@/lib/api/research';
import { useAuthStore } from '@/lib/store/authStore';

/** Asked only for super administrators, once the session is restored, and again every minute. */
export function useResearchSummary() {
  const allowed = useAuthStore((s) => s.isHydrated && !!s.accessToken && !!s.user?.roles?.includes('super_admin'));
  return useQuery({
    queryKey: ['research', 'access-summary'],
    queryFn: researchApi.accessSummary,
    enabled: allowed,
    refetchInterval: 60_000,
    retry: false,
  });
}

/** Applications waiting for a decision; 0 when there are none, or when the count could not be read. */
export function useResearchWaiting(): number {
  return useResearchSummary().data?.counts.waiting ?? 0;
}
