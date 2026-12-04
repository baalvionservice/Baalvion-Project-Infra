import type { Workspace } from './types';

/** Dentists, clinics and hospitals see their day in patients rather than in leads. */
export const isClinic = (workspace: Workspace) => workspace.industry === 'dental' || workspace.industry === 'healthcare';
