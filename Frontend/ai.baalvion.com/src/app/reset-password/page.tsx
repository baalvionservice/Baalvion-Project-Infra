import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { LoadingState } from '@/components/ui';
import { privateMeta } from '@/lib/seo';
import { ResetForm } from './reset-form';

export const metadata = privateMeta('Choose a new password');

export default function ResetPasswordPage() {
  return <AuthShell title="Choose a new password"><Suspense fallback={<LoadingState rows={2} />}><ResetForm /></Suspense></AuthShell>;
}
