import Link from 'next/link';

const choices = [
  ['I am a creator', 'Apply with your channel and see your dashboard.', '/auth/signup/creator'],
  ['I am a brand', 'Register your company and work with creators.', '/auth/signup/brand'],
];

export default function SignUpPage() {
  return (
    <main id="main-content" className="min-h-[75vh] bg-[#f4f3f7] px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl">Create your account</h1>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {choices.map(([title, text, href]) => (
            <Link key={href} href={href} className="border border-slate-200 bg-white p-8 hover:border-slate-900">
              <h2 className="text-2xl">{title}</h2>
              <p className="mt-2 text-slate-600">{text}</p>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-sm text-slate-600">Already have an account? <Link href="/auth/login" className="underline">Sign in</Link></p>
      </div>
    </main>
  );
}
