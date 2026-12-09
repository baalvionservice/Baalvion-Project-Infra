import { Logo } from '@/components/site/logo';
import { PixelField } from '@/components/art/pixel-field';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="flex flex-col justify-center px-5 py-16 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-10"><Logo /></div>
          <h1 className="display text-5xl">{title}</h1>
          {subtitle && <p className="mt-4 text-muted">{subtitle}</p>}
          <div className="mt-10">{children}</div>
          {footer && <div className="mt-10 border-t border-line pt-6 text-sm text-muted">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink text-paper lg:block">
        <PixelField className="absolute inset-0 h-full w-full" cell={22} clear={-0.2} />
        <div className="absolute bottom-0 left-0 p-12">
          <p className="display max-w-md text-6xl">Images, video, audio and 3D.</p>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-paper/60">One account · one balance · one history</p>
        </div>
      </div>
    </div>
  );
}

export const safeNext = (v: string | null) => (v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/dashboard');
