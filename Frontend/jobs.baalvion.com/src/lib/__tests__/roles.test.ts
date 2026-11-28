import { isAdminRole, normalizeRole } from '@/lib/access/roles';

describe('portal role mapping', () => {
  // Every self-registered account is the owner of its own organization.
  it.each(['owner', 'OWNER', 'member', 'viewer', 'unknown', ''])('"%s" is not an admin', (role) => {
    expect(normalizeRole(role)).toBe('CANDIDATE');
    expect(isAdminRole(role)).toBe(false);
  });

  it.each(['super_admin', 'admin', 'manager', 'recruiter', 'interviewer', 'finance'])('"%s" keeps admin access', (role) => {
    expect(isAdminRole(role)).toBe(true);
  });
});
