'use client';

import { useState } from 'react';
import { downloadExport } from '@/lib/api';
import { Icon } from './ui/icons';

export function ExportButton({ kind }: { kind: string }) {
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" onClick={() => downloadExport(kind).then(() => setError(''), (err) => setError(err.message))}>
        <Icon name="download" /> Download spreadsheet
      </button>
      {error && <span role="alert" className="badge bad">{error}</span>}
    </>
  );
}
