'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { fetchData, sendData, type Row } from '@/lib/api';
import { Pager, usePaged } from '@/lib/usePaged';
import { toast } from './ui/feedback';
import { Icon } from './ui/icons';
import { Alert, Empty, Loading, PageHeader, RefreshButton, SearchField } from './ui/kit';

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
  /** Resolves to null to cancel. */
  body: (row: Row) => object | null | Promise<object | null>;
  show: (row: Row) => boolean;
}

interface Props {
  title: string;
  description?: ReactNode;
  /** Set when the table is one of several on a page, so it gets a smaller heading. */
  section?: boolean;
  path: string;
  columns: [string, (row: Row) => ReactNode][];
  actions?: RowAction[];
  create?: { fields: Field[]; path: string; button: string; open: string; transform?: (values: Record<string, string>) => object };
  /** Opens the list already searched, e.g. for a record chosen in the search box. */
  initialSearch?: string;
}

/** A staff list with an optional create form and per-row actions. */
export function Records({ title, description, section, path, columns, actions = [], create, initialSearch }: Props) {
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged(path, initialSearch);
  const [creators, setCreators] = useState<Row[]>([]);
  const [creating, setCreating] = useState(false);
  const needsCreators = create?.fields.some((f) => f.type === 'creator');

  useEffect(() => {
    if (needsCreators) fetchData<Row[]>('creator-options').then(setCreators, () => setError('Could not load creators.'));
  }, [needsCreators, setError]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!create) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await run(() => sendData('POST', create.path, create.transform?.(values) ?? values))) {
      form.reset();
      setCreating(false);
      toast('Saved');
    }
  }

  async function act(action: RowAction, row: Row) {
    const body = await action.body(row);
    if (body && (await run(() => sendData(action.method, action.path(row), body)))) toast(`${action.label}: done`);
  }

  const buttons = (
    <>
      <RefreshButton onClick={() => run()} />
      {create && (
        <button className={creating ? undefined : 'primary'} aria-expanded={creating} onClick={() => setCreating(!creating)}>
          {creating ? 'Cancel' : <><Icon name="plus" /> {create.open}</>}
        </button>
      )}
    </>
  );

  return (
    <div className="section">
      {section ? (
        <div className="sectionhead">
          <h2>{title}</h2>
          <div className="actions">{buttons}</div>
        </div>
      ) : (
        <PageHeader title={title} description={description}>{buttons}</PageHeader>
      )}
      {error && <Alert>{error}</Alert>}
      {create && creating && (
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
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder={`Search ${title.toLowerCase()}`} />
      </div>
      {!rows && !error && <Loading rows={3} />}
      {rows?.length === 0 && <Empty icon="folder" title="Nothing here" />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead>
              <tr>{columns.map(([name]) => <th key={name}>{name}</th>)}{actions.length > 0 && <th>Actions</th>}</tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.id ?? i}>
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
    </div>
  );
}
