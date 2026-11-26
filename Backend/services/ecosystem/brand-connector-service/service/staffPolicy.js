'use strict';
// Baalvion Media staff roles. This file is the only place that says who may do what.

const TYPES = ['membership', 'service', 'contact'];
const read = (...types) => types.map((t) => `enquiry.${t}.read`);
const decide = (...types) => types.flatMap((t) => [`enquiry.${t}.read`, `enquiry.${t}.decide`]);

// super_admin comes only from the identity token and can never be granted from the staff table.
const manageCreators = ['creator.read', 'creator.manage'];

const ROLES = {
    super_admin: { label: 'Super admin', permissions: [...decide(...TYPES), ...manageCreators, 'staff.manage', 'audit.read'] },
    operations_head: { label: 'Operations head', permissions: [...decide(...TYPES), ...manageCreators, 'audit.read'] },
    creator_manager: { label: 'Creator manager', permissions: [...decide('membership'), ...manageCreators] },
    brand_partnerships: { label: 'Brand partnerships', permissions: decide('service') },
    campaign_manager: { label: 'Campaign manager', permissions: read('service') },
    creator_support: { label: 'Creator support', permissions: [...decide('contact'), ...read('service'), 'creator.read'] },
    rights_specialist: { label: 'Copyright specialist', permissions: [] },
    finance_maker: { label: 'Finance (prepares payouts)', permissions: [] },
    finance_approver: { label: 'Finance (approves payouts)', permissions: [] },
    legal_compliance: { label: 'Legal and compliance', permissions: [...read(...TYPES), 'creator.read', 'audit.read'] },
    technology: { label: 'Technology', permissions: ['audit.read'] },
    analyst: { label: 'Analyst', permissions: [] },
    auditor: { label: 'Read-only auditor', permissions: [...read(...TYPES), 'creator.read', 'audit.read'] },
};

const ASSIGNABLE_ROLES = Object.keys(ROLES).filter((r) => r !== 'super_admin');

const permissionsFor = (role) => (ROLES[role] ? ROLES[role].permissions : []);
const readableTypes = (permissions) => TYPES.filter((t) => permissions.includes(`enquiry.${t}.read`));

module.exports = { TYPES, ROLES, ASSIGNABLE_ROLES, permissionsFor, readableTypes };
