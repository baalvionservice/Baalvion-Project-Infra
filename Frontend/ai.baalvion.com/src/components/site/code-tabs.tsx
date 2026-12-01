'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/components/ui';

export function CodeTabs({ tabs }: { tabs: { label: string; code: string }[] }) {
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  const copy = () => { void navigator.clipboard.writeText(tabs[i]!.code); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <div className="border border-foreground bg-ink text-paper">
      <div className="flex items-center border-b border-paper/15">
        {tabs.map((t, n) => (
          <button key={t.label} type="button" onClick={() => setI(n)} className={cn('focus-ring border-r border-paper/15 px-4 py-2.5 font-mono text-xs uppercase tracking-wider', n === i ? 'bg-paper text-ink' : 'text-paper/60 hover:text-paper')}>{t.label}</button>
        ))}
        <button type="button" onClick={copy} className="focus-ring ml-auto flex items-center gap-1.5 px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-paper/60 hover:text-paper">{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-[0.8rem] leading-relaxed"><code>{tabs[i]!.code}</code></pre>
    </div>
  );
}
