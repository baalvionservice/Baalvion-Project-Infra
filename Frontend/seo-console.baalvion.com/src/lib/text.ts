export const PRODUCT = 'Baalvion RankDesk';
export const STAGE = 'Beta';

export const date = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const number = (value: number) => value.toLocaleString('en-IN');

export const checkName = (id: string) => id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
