export const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900';
export const card = 'rounded-3xl bg-white p-6 text-slate-900 md:p-8';
export const action = 'rounded-xl bg-slate-950 px-6 py-3 text-sm font-bold uppercase text-white hover:bg-primary';

export const apiMessage = (err: unknown) =>
  (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ??
  'Something went wrong. Please try again.';
