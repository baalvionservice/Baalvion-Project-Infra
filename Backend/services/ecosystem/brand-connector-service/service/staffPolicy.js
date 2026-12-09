'use strict';
// Baalvion Media staff roles. This file is the only place that says who may do what.

const TYPES = ['membership', 'service', 'contact'];
const read = (...types) => types.map((t) => `enquiry.${t}.read`);
const decide = (...types) => types.flatMap((t) => [`enquiry.${t}.read`, `enquiry.${t}.decide`]);

// super_admin comes only from the identity token and can never be granted from the staff table.
const manageCreators = ['creator.read', 'creator.manage'];

// Added after the role table so each role's brand and brief access is listed in one place.
const BRAND_ACCESS = {
    super_admin: ['brand.read', 'brand.manage', 'brief.read', 'brief.manage'],
    operations_head: ['brand.read', 'brand.manage', 'brief.read', 'brief.manage'],
    brand_partnerships: ['brand.read', 'brand.manage', 'brief.read', 'brief.manage'],
    campaign_manager: ['brand.read', 'brief.read', 'brief.manage'],
    legal_compliance: ['brand.read', 'brief.read'],
    auditor: ['brand.read', 'brief.read'],
};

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
    production_team: { label: 'Production team', permissions: [] },
};

for (const [role, extra] of Object.entries(BRAND_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

const SUPPORT_ACCESS = {
    super_admin: ['ticket.read', 'ticket.manage', 'outbox.read'],
    operations_head: ['ticket.read', 'ticket.manage', 'outbox.read'],
    creator_support: ['ticket.read', 'ticket.manage'],
    creator_manager: ['ticket.read', 'ticket.manage'],
    legal_compliance: ['ticket.read'],
    auditor: ['ticket.read'],
};
for (const [role, extra] of Object.entries(SUPPORT_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

const rw = (area) => [`${area}.read`, `${area}.manage`];
const OPERATIONS_ACCESS = {
    super_admin: [...rw('contract'), ...rw('rights'), ...rw('network'), 'finance.read', 'finance.prepare', 'finance.approve', 'report.read', 'health.read', 'directory.read'],
    operations_head: [...rw('contract'), ...rw('rights'), ...rw('network'), 'finance.read', 'report.read', 'directory.read'],
    creator_manager: [...rw('contract'), ...rw('network'), 'rights.read', 'directory.read'],
    legal_compliance: [...rw('contract'), ...rw('rights'), 'directory.read'],
    rights_specialist: [...rw('rights'), 'network.read', 'directory.read'],
    finance_maker: ['finance.read', 'finance.prepare', 'directory.read'],
    finance_approver: ['finance.read', 'finance.approve'],
    technology: ['health.read', 'network.read'],
    analyst: ['report.read'],
    auditor: ['contract.read', 'rights.read', 'network.read', 'finance.read', 'report.read'],
};
for (const [role, extra] of Object.entries(OPERATIONS_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

for (const role of ['super_admin', 'operations_head', 'creator_manager', 'legal_compliance']) {
    ROLES[role].permissions = [...ROLES[role].permissions, 'documents.read'];
}

for (const role of ['super_admin', 'operations_head', 'legal_compliance']) {
    ROLES[role].permissions = [...ROLES[role].permissions, 'privacy.manage'];
}

const ASSIGNABLE_ROLES = Object.keys(ROLES).filter((r) => r !== 'super_admin');

// Production work: who may see it, and who may change it.
const PRODUCTION_ACCESS = {
    super_admin: [...rw('production')],
    operations_head: [...rw('production')],
    production_team: [...rw('production'), 'directory.read'],
    creator_manager: [...rw('production')],
    campaign_manager: [...rw('production'), 'directory.read'],
    brand_partnerships: ['production.read'],
    legal_compliance: ['production.read'],
    auditor: ['production.read'],
};
for (const [role, extra] of Object.entries(PRODUCTION_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

// Releasing a video on our own channels, and managing those channels, is a manager's decision.
for (const role of ['super_admin', 'operations_head']) ROLES[role].permissions = [...ROLES[role].permissions, 'production.approve'];

// Channel research (public YouTube data): many may look, a few may add channels and spend the daily quota.
const RESEARCH_ACCESS = {
    super_admin: [...rw('research')],
    operations_head: [...rw('research')],
    creator_manager: [...rw('research')],
    production_team: ['research.read'],
    campaign_manager: ['research.read'],
    analyst: ['research.read'],
    auditor: ['research.read'],
};
for (const [role, extra] of Object.entries(RESEARCH_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

// Regional teams and announcements to creators. Anyone who can see creators can see the teams.
// Writing an announcement and sending it are separate, and the sender must not be the writer.
const NETWORK_ACCESS = {
    super_admin: ['region.read', 'region.manage', 'announcement.read', 'announcement.write', 'announcement.send'],
    operations_head: ['region.read', 'region.manage', 'announcement.read', 'announcement.write', 'announcement.send'],
    creator_manager: ['region.read', 'announcement.read', 'announcement.write'],
    creator_support: ['region.read', 'announcement.read', 'announcement.write'],
    legal_compliance: ['region.read', 'announcement.read'],
    auditor: ['region.read', 'announcement.read'],
};
for (const [role, extra] of Object.entries(NETWORK_ACCESS)) ROLES[role].permissions = [...ROLES[role].permissions, ...extra];

const permissionsFor = (role) => (ROLES[role] ? ROLES[role].permissions : []);
const readableTypes = (permissions) => TYPES.filter((t) => permissions.includes(`enquiry.${t}.read`));

module.exports = { TYPES, ROLES, ASSIGNABLE_ROLES, permissionsFor, readableTypes };
