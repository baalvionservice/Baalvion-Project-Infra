'use client';

import { useState } from 'react';
import { downloadExport } from '@/lib/api';
import { Icon } from './ui/icons';

export function ExportButton({ kind, filters = '', label }: { kind: string; filters?: string; label?: string }) {
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" onClick={() => downloadExport(kind, filters).then(() => setError(''), (err) => setError(err.message))}>
        <Icon name="download" /> {label ?? (filters ? 'Download these results' : 'Download spreadsheet')}
      </button>
      {error && <span role="alert" className="badge bad">{error}</span>}
    </>
  );
}
