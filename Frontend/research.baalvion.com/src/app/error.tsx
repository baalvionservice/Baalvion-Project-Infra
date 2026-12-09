'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18n';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="center-page">
      <p className="kicker">{t('err.kicker')}</p>
      <h1>{t('err.title')}</h1>
      <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto' }}>{t('err.body')}</p>
      <p style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
        <button className="btn btn-primary" onClick={reset}>{t('common.tryAgain')}</button>
        <Link href="/" className="btn">{t('common.home')}</Link>
      </p>
    </div>
  );
}
