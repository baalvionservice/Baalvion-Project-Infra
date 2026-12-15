/**
 * @file landing.ts
 * @description Where an account lands after sign-in.
 *
 * Every organization type and persona names a home dashboard, but the launch scope switches some of
 * those off. Sending an account to one of them shows "Page not found", so resolve the home through
 * here instead of reading it straight from the registry.
 */
import { getDashboardForOrgType, isPlatformOrgType, OrgType } from '@/core/organizations';
import { getPersona, personaAllowsPath } from '@/core/personas';
import { UserRole } from '@/core/roles';
import { isHiddenAtLaunch } from './launch-scope';
import { PATHS } from './paths';

export function resolveLandingPath(
  orgType: OrgType | null | undefined,
  role: UserRole,
  scope: string | undefined = process.env.NEXT_PUBLIC_LAUNCH_SCOPE,
): string {
  const persona = getPersona(role);
  const home = orgType ? getDashboardForOrgType(orgType) : persona.home;
  if (!isHiddenAtLaunch(home, scope)) return home;

  // Platform administrators still have the governance overview to work from.
  const isPlatform = orgType ? isPlatformOrgType(orgType) : persona.godView === true;
  if (isPlatform) return PATHS.GOVERNANCE;

  // Older role-based accounts that may already use the general dashboard keep it.
  if (!orgType && personaAllowsPath(persona, PATHS.DASHBOARD)) return PATHS.DASHBOARD;

  // Institutions get a workspace page that states plainly what is open to them today.
  if (orgType) return PATHS.INSTITUTION;

  return PATHS.ACCOUNT_UNAVAILABLE;
}
