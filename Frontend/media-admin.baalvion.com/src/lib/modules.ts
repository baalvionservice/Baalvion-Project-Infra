// Work that is not built yet, and which roles are waiting for it.
export interface PlannedModule {
  name: string;
  phase: number;
  roles: string[];
  will: string;
}

const all = ['super_admin', 'operations_head'];

export const PLANNED: PlannedModule[] = [
  { name: 'YouTube connection', phase: 7, roles: [...all, 'technology', 'creator_manager'], will: 'Official sign-in and verified channel figures, after Google approves the app.' },
  { name: 'Creator academy', phase: 9, roles: [...all, 'creator_manager'], will: 'Courses and policy training.' },
];

export const plannedFor = (role: string) => PLANNED.filter((m) => m.roles.includes(role));
