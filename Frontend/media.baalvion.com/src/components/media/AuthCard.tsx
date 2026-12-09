import Link from 'next/link';
import { authCard } from '@/components/media/dashboard';

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main id="main-content" className="min-h-[75vh] bg-[#f4f3f7] px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-md space-y-4">
        <h1 className="text-4xl">{title}</h1>
        <div className={`${authCard} space-y-4 text-sm`}>{children}</div>
        <p className="text-sm text-slate-600">
          <Link href="/auth/login" className="underline">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}

/** Calls the login service through the same-origin proxy. Throws its message on failure. */
export async function authPost(path: string, body: object) {
  const res = await fetch(`/auth-bff/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.error?.message || 'Something went wrong. Please try again.');
  }
}
