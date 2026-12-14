import { describe, expect, it } from 'vitest';
import { canAccessDashboard } from './authorization';
import { MEMBERSHIP_ROLES, ORG_TYPE_CONFIG, OrgType } from './organizations';
import { getPersona, personaAllowsPath } from './personas';
import { USER_ROLES } from './roles';

const PLATFORM_SCREENS = [
  '/governance', '/governance/platform-admin', '/governance/organizations', '/governance/identity',
  '/governance/permissions', '/governance/security', '/governance/master-data', '/governance/onboarding',
  '/governance/platform-status',
];

const asOwner = (orgType: OrgType) => ({ orgType, role: MEMBERSHIP_ROLES.OWNER, isPlatformAdmin: false });
const orgTypes = (Object.keys(ORG_TYPE_CONFIG) as OrgType[]).filter((t) => t !== 'platform_owner');
const customerRoles = [USER_ROLES.MEMBER, USER_ROLES.ORG_OWNER, USER_ROLES.BUYER, USER_ROLES.SELLER, USER_ROLES.AGENT];

describe('platform admin screens', () => {
  it.each(orgTypes)('stay closed to the owner of a %s company', (orgType) => {
    for (const path of PLATFORM_SCREENS) expect(canAccessDashboard(asOwner(orgType), path), path).toBe(false);
  });

  it.each(customerRoles)('stay closed to a %s account without a company type', (role) => {
    for (const path of PLATFORM_SCREENS) expect(personaAllowsPath(getPersona(role), path), path).toBe(false);
  });

  it('open for the platform owner', () => {
    for (const path of PLATFORM_SCREENS) expect(canAccessDashboard(asOwner('platform_owner'), path), path).toBe(true);
  });

  it('leave the compliance agency its own review screen', () => {
    expect(canAccessDashboard(asOwner('compliance_agency'), '/governance/compliance-admin')).toBe(true);
  });
});
