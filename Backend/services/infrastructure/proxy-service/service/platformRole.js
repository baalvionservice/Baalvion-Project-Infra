'use strict';
/**
 * Platform roles operate across every organization, so a customer organization can never hold one.
 * Inside this service they are honoured only for accounts of the operator's own organization
 * (central-authority tokens are checked by the central sign-in service instead).
 */
const PLATFORM_ROLES = new Set(['platform_admin', 'super_admin']);
const PLATFORM_ORG_SLUG = process.env.PLATFORM_ORG_SLUG || 'baalvion-platform';

const isPlatformRole = (role) => PLATFORM_ROLES.has(String(role || '').trim().toLowerCase());

async function isPlatformOrg(orgId) {
  const db = require('../models');
  const org = await db.organizations.findByPk(orgId);
  return !!org && org.slug === PLATFORM_ORG_SLUG;
}

module.exports = { PLATFORM_ROLES, PLATFORM_ORG_SLUG, isPlatformRole, isPlatformOrg };
