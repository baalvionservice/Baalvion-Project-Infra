/**
 * @file launch-scope.ts
 * @description Which parts of the app are switched off for the first public launch.
 *
 * The launch serves Indian exporters and the customs brokers who work for them (see the
 * "Baalvion Trade — Launch Plan"). Surfaces built for other audiences, or that still show
 * simulated data, are hidden until after launch: they are NOT deleted, only unreachable.
 *
 * Enforced in two places from this one list:
 *   • middleware.ts answers 404 for a hidden path, so a typed URL cannot reach it;
 *   • the sidebar leaves hidden routes out of the navigation.
 *
 * Set NEXT_PUBLIC_LAUNCH_SCOPE=full (at build time: NEXT_PUBLIC_* is inlined) to show
 * everything again, e.g. in local development of a hidden module. Unset means the launch
 * scope applies, so a build that forgets the variable is the safe one.
 */

export const LAUNCH_HIDDEN_PREFIXES: readonly string[] = [
  // Simulated intelligence and command surfaces.
  '/executive',
  '/crisis-center',
  '/intelligence-hub',
  '/discovery',
  // Marketplace, auctions and money movement beyond subscriptions: after launch.
  '/marketplace',
  '/sourcing/auctions',
  '/escrow',
  '/financials',
  '/finance-settlement',
  '/insurance',
  '/warehouse-management',
  // Duplicate of /governance with sovereign and bank surfaces.
  '/oversight',
  // Sovereign "supreme command" surfaces.
  '/singularity-command',
  '/infinity-command',
  '/eternal-command',
  '/quantum-command',
  '/continuity-command',
  '/ascension-command',
  '/absolute-infinity-command',
  '/godsystem-command',
  '/eternal-absolute-command',
  // Governance pages for governments and banks, or showing simulated data. The pages the
  // team needs to run the platform (onboarding review, organizations, approvals, policies,
  // disputes, audit logs, identity and security, master data, platform status) stay.
  '/governance/sovereign-admin',
  '/governance/sovereign-command',
  '/governance/strategy-intelligence',
  '/governance/commerce-command',
  '/governance/economic-command',
  '/governance/enterprise-cognition',
  '/governance/ai-command-center',
  '/governance/war-room',
  '/governance/emergency-ops',
  '/governance/bank-admin',
  '/governance/customs',
  '/governance/regulatory',
  '/governance/directives',
  '/governance/maritime',
  '/governance/intelligence',
  '/governance/control-tower',
  '/governance/infrastructure',
  '/governance/resilience',
  '/governance/deployment',
  '/governance/automation',
  '/governance/interoperability',
  '/governance/workflow-builder',
  '/governance/observability',
];

export function launchScopeActive(scope: string | undefined = process.env.NEXT_PUBLIC_LAUNCH_SCOPE): boolean {
  return (scope || '').trim().toLowerCase() !== 'full';
}

/** True when `pathname` belongs to a surface hidden for the launch. */
export function isHiddenAtLaunch(
  pathname: string,
  scope: string | undefined = process.env.NEXT_PUBLIC_LAUNCH_SCOPE,
): boolean {
  if (!launchScopeActive(scope)) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return LAUNCH_HIDDEN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}
