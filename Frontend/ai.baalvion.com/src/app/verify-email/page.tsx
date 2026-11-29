import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { LoadingState } from '@/components/ui';
import { privateMeta } from '@/lib/seo';
import { Verify } from './verify';

export const metadata = privateMeta('Verify your email');

export default function VerifyEmailPage() {
  return <AuthShell title="Verify your email"><Suspense fallback={<LoadingState rows={1} />}><Verify /></Suspense></AuthShell>;
}
