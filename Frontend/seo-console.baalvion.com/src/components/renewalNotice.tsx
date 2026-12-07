import { Notice } from './ui';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';

const WARN_DAYS = 7;

/** Plans do not renew by themselves, so the console says when one is about to end. */
export function RenewalNotice({ until }: { until: string | null }) {
  if (!until) return null;
  const days = Math.ceil((new Date(until).getTime() - Date.now()) / 86_400_000);
  if (days > WARN_DAYS || days < 0) return null;
  return (
    <div className="mb-5">
      <Notice tone="warn">Your plan ends on {date(until)}. <a className="link" href={`${BASE_PATH}/billing`}>Add more time</a> to keep your limits.</Notice>
    </div>
  );
}
