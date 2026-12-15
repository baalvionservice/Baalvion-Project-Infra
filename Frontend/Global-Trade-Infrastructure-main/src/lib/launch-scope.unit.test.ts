import { describe, expect, it } from 'vitest';
import { isHiddenAtLaunch, launchScopeActive, LAUNCH_HIDDEN_PREFIXES } from './launch-scope';
import { ROUTE_REGISTRY } from '@/core/routes';

describe('launch scope', () => {
  it('is on unless the scope is explicitly "full"', () => {
    expect(launchScopeActive(undefined)).toBe(true);
    expect(launchScopeActive('')).toBe(true);
    expect(launchScopeActive('launch')).toBe(true);
    expect(launchScopeActive('full')).toBe(false);
    expect(launchScopeActive(' FULL ')).toBe(false);
  });

  it('hides out-of-scope surfaces and everything under them', () => {
    expect(isHiddenAtLaunch('/crisis-center', undefined)).toBe(true);
    expect(isHiddenAtLaunch('/intelligence-hub/risk', undefined)).toBe(true);
    expect(isHiddenAtLaunch('/governance/sovereign-command', undefined)).toBe(true);
    expect(isHiddenAtLaunch('/financials/trade-finance/', undefined)).toBe(true);
  });

  it('keeps the launch surfaces and the pages that run the platform', () => {
    for (const path of [
      '/', '/login', '/dashboard', '/compliance', '/compliance-regulatory/hs-codes',
      '/sanctions-screening', '/documents', '/shipments', '/trade-ops', '/customs/abc',
      '/settings', '/organization/users', '/governance', '/governance/onboarding',
      '/governance/audit-logs', '/governance/compliance-admin', '/governance/disputes/abc',
      '/governance/security/audit', '/shipping-directory', '/agent/dashboard', '/agent/tasks',
    ]) {
      expect(isHiddenAtLaunch(path, undefined), path).toBe(false);
    }
  });

  it('keeps screens with no working feature switched off', () => {
    for (const path of [
      '/agents', '/messages', '/negotiations/contracts', '/governance/approvals', '/governance/policies',
      '/governance/permissions', '/governance/platform-admin', '/governance/security',
      '/governance/security/rbac', '/governance/compliance-admin/risk', '/onboard/buyer', '/onboard/seller',
    ]) {
      expect(isHiddenAtLaunch(path, undefined), path).toBe(true);
    }
  });

  it('keeps the institution sign-up paths open', () => {
    for (const path of ['/onboard', '/onboard/logistics', '/onboard/banking', '/onboard/customs', '/onboard/government', '/institution']) {
      expect(isHiddenAtLaunch(path, undefined), path).toBe(false);
    }
  });

  it('matches whole path segments only', () => {
    expect(isHiddenAtLaunch('/executive-summary', undefined)).toBe(false);
    expect(isHiddenAtLaunch('/marketplaces', undefined)).toBe(false);
  });

  it('shows everything when the scope is "full"', () => {
    for (const p of LAUNCH_HIDDEN_PREFIXES) expect(isHiddenAtLaunch(p, 'full')).toBe(false);
  });

  it('leaves a usable navigation for every route category that remains', () => {
    const visible = ROUTE_REGISTRY.filter((r) => !isHiddenAtLaunch(r.path, undefined));
    const cats = new Set(visible.map((r) => r.category));
    for (const c of ['COMMAND', 'EXECUTION', 'LOGISTICS', 'COMPLIANCE', 'GOVERNANCE', 'IDENTITY']) {
      expect(cats.has(c as never), c).toBe(true);
    }
    expect(visible.some((r) => r.path === '/intelligence-hub')).toBe(false);
  });
});
