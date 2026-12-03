import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site-url';
import { getLeaderboard } from '@/lib/ranking-engine';

export const metadata: Metadata = {
  title: 'Skill Leaderboard',
  description:
    'See the top-ranked candidates on NEW AI Skills Team ranked by verified real-world skill performance. Discover who is leading the market.',
  alternates: {
    canonical: absoluteUrl('/leaderboard'),
  },
  openGraph: {
    url: absoluteUrl('/leaderboard'),
    title: 'Skill Leaderboard | NEW AI Skills Team',
    description:
      'See the top-ranked candidates ranked by verified real-world skill performance.',
  },
};
import type { User, RoleCategory } from '@/lib/types';
import { LeaderboardClientPage } from './leaderboard-client-page';

// Reaches ctm-service transitively (ranking-engine -> @/lib/api), which throws CtmDataError
// when the service is unreachable. Prerendering this at build time therefore fails.
export const dynamic = 'force-dynamic';

// Reusing a similar ranking type from the admin dashboard
export type PublicCandidateRanking = {
  rank: number;
  candidate: User;
  aggregatedScore: number;
  primaryRole?: RoleCategory;
  tasksCompleted: number;
};

export default async function PublicLeaderboardPage() {
    const leaderboardData = await getLeaderboard().catch(() => null);

    if (!leaderboardData) {
        return (
            <div className="container py-24 text-center">
                <h1 className="font-headline text-3xl font-bold">Skill Leaderboard</h1>
                <p className="mt-4 text-muted-foreground">
                    The leaderboard isn&apos;t available right now. Please check back later.
                </p>
            </div>
        );
    }

    // Adapt the full leaderboard data to the public format
    const publicLeaderboardData: PublicCandidateRanking[] = leaderboardData.map(item => ({
        rank: item.rank,
        candidate: item.candidate,
        aggregatedScore: item.aggregatedScore,
        primaryRole: item.primaryRole,
        tasksCompleted: item.tasksCompleted,
    }));

    return <LeaderboardClientPage initialData={publicLeaderboardData} />;
}
