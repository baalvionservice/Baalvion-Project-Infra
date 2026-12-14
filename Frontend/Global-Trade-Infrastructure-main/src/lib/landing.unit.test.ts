import { describe, expect, it } from 'vitest';
import { ORG_TYPE_CONFIG, OrgType } from '@/core/organizations';
import { USER_ROLES } from '@/core/roles';
import { resolveLandingPath } from './landing';
import { isHiddenAtLaunch } from './launch-scope';
import { PATHS } from './paths';

const orgTypes = Object.keys(ORG_TYPE_CONFIG) as OrgType[];
const roles = Object.values(USER_ROLES);

describe('landing page after sign-in', () => {
  it.each(orgTypes)('never sends a %s organization to a switched-off page', (orgType) => {
    const path = resolveLandingPath(orgType, USER_ROLES.MEMBER, undefined);
    expect(isHiddenAtLaunch(path, undefined), path).toBe(false);
  });

  it.each(roles)('never sends the %s role to a switched-off page', (role) => {
    const path = resolveLandingPath(null, role, undefined);
    expect(isHiddenAtLaunch(path, undefined), path).toBe(false);
  });

  it('sends the platform owner to the governance overview', () => {
    expect(resolveLandingPath('platform_owner', USER_ROLES.MEMBER, undefined)).toBe(PATHS.GOVERNANCE);
  });

  it.each(['bank', 'insurance_provider', 'customs_authority', 'regulator'] as OrgType[])(
    'tells a %s organization its workspace is not open',
    (orgType) => {
      expect(resolveLandingPath(orgType, USER_ROLES.MEMBER, undefined)).toBe(PATHS.ACCOUNT_UNAVAILABLE);
    },
  );

  it.each(orgTypes)('keeps the own dashboard of %s when everything is switched on', (orgType) => {
    expect(resolveLandingPath(orgType, USER_ROLES.MEMBER, 'full')).toBe(ORG_TYPE_CONFIG[orgType].home);
  });
});
