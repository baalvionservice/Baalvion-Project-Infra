import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { GoogleButton } from '@/components/auth/google-button';
import { privateMeta } from '@/lib/seo';
import { RegisterForm } from './register-form';

export const metadata = privateMeta('Create an account');

export default function RegisterPage() {
  return (
    <AuthShell title="Create your account" subtitle="Free to start. Verify your email to receive your monthly credits." footer={<p>Already have an account? <Link href="/login" className="text-foreground underline-offset-4 hover:underline">Sign in</Link></p>}>
      <GoogleButton />
      <RegisterForm />
    </AuthShell>
  );
}
