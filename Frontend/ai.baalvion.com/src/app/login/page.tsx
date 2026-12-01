import Link from 'next/link';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { GoogleButton } from '@/components/auth/google-button';
import { LoadingState } from '@/components/ui';
import { privateMeta } from '@/lib/seo';
import { LoginForm } from './login-form';

export const metadata = privateMeta('Sign in');

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in with your Baalvion account." footer={<div className="space-y-2">
      <p><Link href="/forgot-password" className="text-foreground underline-offset-4 hover:underline">Forgotten your password?</Link></p>
      <p>New here? <Link href="/register" className="text-foreground underline-offset-4 hover:underline">Create a free account</Link></p>
    </div>}>
      <GoogleButton />
      <Suspense fallback={<LoadingState rows={2} />}><LoginForm /></Suspense>
    </AuthShell>
  );
}
