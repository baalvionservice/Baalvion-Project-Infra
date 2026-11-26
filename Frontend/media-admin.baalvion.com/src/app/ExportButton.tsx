'use client';

import { useState } from 'react';
import { downloadExport } from '@/lib/api';

export function ExportButton({ kind }: { kind: string }) {
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" onClick={() => downloadExport(kind).then(() => setError(''), (err) => setError(err.message))}>
        Download spreadsheet
      </button>
      {error && <span role="alert" className="error">{error}</span>}
    </>
  );
}
