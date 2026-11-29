export function Code({ children, title }: { children: string; title?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[hsl(230_20%_5%)]">
      {title && <div className="border-b border-line px-4 py-2 font-mono text-xs text-muted">{title}</div>}
      <pre className="overflow-x-auto p-4 font-mono text-[0.8rem] leading-relaxed text-[hsl(40_20%_90%)]"><code>{children}</code></pre>
    </div>
  );
}
