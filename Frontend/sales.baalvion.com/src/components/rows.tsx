'use client';

import { Button, Field } from '@/components/ui';

export interface Column {
  key: string;
  label: string;
  maxLength: number;
  required?: boolean;
  long?: boolean;
}

/** An editable list of small records, such as questions and their answers. */
export function Rows<T extends object>({ items, onChange, columns, blank, add, max }: {
  items: T[];
  onChange: (items: T[]) => void;
  columns: Column[];
  blank: T;
  add: string;
  max: number;
}) {
  const edit = (index: number, key: string, value: string) => onChange(items.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  return (
    <>
      {items.map((item, index) => (
        <div key={index} className="grid items-start gap-3 border-b border-line p-4 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-3">
            {columns.map((c) => {
              const value = String((item as Record<string, unknown>)[c.key] ?? '');
              return (
                <Field key={c.key} label={`${c.label} ${index + 1}`}>
                  {c.long ? (
                    <textarea rows={2} required={c.required} maxLength={c.maxLength} value={value} onChange={(e) => edit(index, c.key, e.target.value)} className="control py-2" />
                  ) : (
                    <input required={c.required} maxLength={c.maxLength} value={value} onChange={(e) => edit(index, c.key, e.target.value)} className="control" />
                  )}
                </Field>
              );
            })}
          </div>
          <Button tone="danger" className="sm:mt-[22px]" onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</Button>
        </div>
      ))}
      <div className="p-4"><Button disabled={items.length >= max} onClick={() => onChange([...items, { ...blank }])}>{add}</Button></div>
    </>
  );
}
