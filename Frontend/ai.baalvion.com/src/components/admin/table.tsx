export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface text-xs text-muted"><tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{empty ? <tr><td colSpan={head.length} className="px-4 py-10 text-center text-muted">Nothing to show.</td></tr> : children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <td className={`px-4 py-3 align-top ${className}`}>{children}</td>;

export const usd = (micros: number | null | undefined) => (micros === null || micros === undefined ? '—' : `$${(Number(micros) / 1e6).toFixed(Number(micros) < 1e6 ? 4 : 2)}`);
