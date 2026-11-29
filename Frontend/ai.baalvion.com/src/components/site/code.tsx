export function Code({ children, title }: { children: string; title?: string }) {
  return (
    <div className="overflow-hidden border border-foreground bg-ink text-paper">
      {title && <div className="border-b border-paper/15 px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-paper/60">{title}</div>}
      <pre className="overflow-x-auto p-5 font-mono text-[0.8rem] leading-relaxed"><code>{children}</code></pre>
    </div>
  );
}
