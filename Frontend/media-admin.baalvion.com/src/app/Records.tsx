'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { fetchData, sendData, type Row } from '@/lib/api';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'textarea' | 'creator' | 'select';
  options?: string[];
}

export interface RowAction {
  label: string;
  method: 'POST' | 'PATCH';
  path: (row: Row) => string;
  /** Returns null to cancel. */
  body: (row: Row) => object | null;
  show: (row: Row) => boolean;
}

interface Props {
  title: string;
  path: string;
  columns: [string, (row: Row) => ReactNode][];
  actions?: RowAction[];
  create?: { fields: Field[]; path: string; button: string; transform?: (values: Record<string, string>) => object };
  children?: (reload: () => void) => ReactNode;
}

/** A staff list with an optional create form and per-row actions. */
export function Records({ title, path, columns, actions = [], create, children }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [creators, setCreators] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const needsCreators = create?.fields.some((f) => f.type === 'creator');

  const run = useCallback(
    async (change?: () => Promise<unknown>) => {
      try {
        await change?.();
        setRows(await fetchData<Row[]>(path));
        setError('');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
        return false;
      }
    },
    [path],
  );

  useEffect(() => {
    run();
  }, [run]);

  useEffect(() => {
    if (needsCreators) fetchData<Row[]>('creator-options').then(setCreators, () => setError('Could not load creators.'));
  }, [needsCreators]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!create) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await run(() => sendData('POST', create.path, create.transform?.(values) ?? values))) form.reset();
  }

  function act(action: RowAction, row: Row) {
    const body = action.body(row);
    if (body) run(() => sendData(action.method, action.path(row), body));
  }

  return (
    <>
      <div className="title"><h1>{title}</h1><button onClick={() => run()}>Refresh</button></div>
      {error && <p role="alert" className="error">{error}</p>}
      {children?.(() => run())}
      {create && (
        <form onSubmit={onCreate} className="card form">
          {create.fields.map((f) => (
            <label key={f.name} className={f.type === 'textarea' ? 'wide' : undefined}>
              {f.label}
              {f.type === 'textarea' ? (
                <textarea name={f.name} required rows={6} />
              ) : f.type === 'creator' || f.type === 'select' ? (
                <select name={f.name} required defaultValue="">
                  <option value="" disabled>Choose</option>
                  {f.type === 'creator'
                    ? creators.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)
                    : f.options?.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input name={f.name} required type={f.type ?? 'text'} step={f.type === 'number' ? '0.01' : undefined} />
              )}
            </label>
          ))}
          <div className="wide"><button className="primary">{create.button}</button></div>
        </form>
      )}
      {rows?.length === 0 && <p className="muted">Nothing here yet.</p>}
      {rows && rows.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>{columns.map(([name]) => <th key={name}>{name}</th>)}{actions.length > 0 && <th>Actions</th>}</tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {columns.map(([name, cell]) => <td key={name}>{cell(row)}</td>)}
                  {actions.length > 0 && (
                    <td className="actions-cell">
                      {actions.filter((a) => a.show(row)).map((a) => <button key={a.label} onClick={() => act(a, row)}>{a.label}</button>)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
