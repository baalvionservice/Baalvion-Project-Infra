'use strict';
const { randomUUID } = require('node:crypto');
const { transaction } = require('../db');
const { COUNTRIES, INDUSTRIES, OPEN_INDUSTRIES } = require('../domain/market');
const { normalizePhone } = require('../domain/phone');
const { fromTemplate } = require('../domain/agentTemplates');
const { badRequest, conflict, forbidden, notFound } = require('../utils/errors');
const workspaces = require('./workspaces');
const agents = require('./agents');
const projects = require('./projects');
const inventory = require('./property/inventory');
const invitations = require('./invitations');
const salesLog = require('./salesLog');

const plain = (fn) => transaction({}, fn);

const find = (userId) => plain(async (client) => (await client.query(
    'SELECT user_id AS "userId", name, areas FROM salespeople WHERE user_id = $1 AND removed_at IS NULL', [userId],
)).rows[0] ?? null);

const options = () => ({
    countries: Object.entries(COUNTRIES).map(([id, c]) => ({ id, label: c.label, callingCode: c.callingCode })),
    industries: OPEN_INDUSTRIES.map((id) => ({ id, label: INDUSTRIES[id].label })),
});

const shape = (r) => ({
    id: r.id,
    businessName: r.business_name,
    industry: r.industry,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    country: r.country,
    area: r.area,
    notes: r.notes,
    status: r.status,
    salespersonId: r.salesperson_id,
    salespersonName: r.salesperson_name ?? null,
    invitationExpiresAt: r.invitation_expires_at ?? null,
    // Set only when a link ran out unused and nothing newer is waiting.
    linkLapsedAt: r.invitation_expires_at ? null : r.link_lapsed_at ?? null,
    joinedAt: r.joined_at ?? null,
    nextVisitAt: r.next_visit_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

const SELECT = `SELECT c.*, s.name AS salesperson_name,
    (SELECT max(i.expires_at) FROM invitations i
      WHERE i.customer_id = c.id AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()) AS invitation_expires_at,
    (SELECT max(i.expires_at) FROM invitations i
      WHERE i.customer_id = c.id AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at <= now()) AS link_lapsed_at,
    (SELECT max(i.accepted_at) FROM invitations i WHERE i.customer_id = c.id) AS joined_at
  FROM customers c LEFT JOIN salespeople s ON s.user_id = c.salesperson_id`;

/** A salesperson sees their own businesses; platform staff see everyone's. */
const visible = (seller) => (seller.isOperator ? null : seller.userId);

async function load(client, seller, id, { forUpdate = false } = {}) {
    const { rows: [row] } = await client.query(
        `SELECT * FROM customers WHERE id = $1 AND ($2::text IS NULL OR salesperson_id = $2)${forUpdate ? ' FOR UPDATE' : ''}`,
        [id, visible(seller)],
    );
    if (!row) throw notFound('Business');
    return row;
}

const read = async (client, id) => shape((await client.query(`${SELECT} WHERE c.id = $1`, [id])).rows[0]);

const phoneFor = (country, input) => {
    if (!input) return null;
    const parsed = normalizePhone(input, COUNTRIES[country].callingCode);
    if (parsed.ok) return parsed.e164;
    throw badRequest(parsed.error === 'phone_needs_country_code'
        ? `Write the number with its country code, starting +${COUNTRIES[country].callingCode}.`
        : 'That is not a usable phone number.');
};

const onePerPhone = async (work) => {
    try {
        return await work();
    } catch (err) {
        if (err.code !== '23505' || err.constraint !== 'uq_customer_phone') throw err;
        throw conflict('That phone number is already on the sales list. Ask your manager who is handling it.');
    }
};

const customers = {
    list: (seller, { area, status } = {}) => plain(async (client) => (await client.query(
        `${SELECT} WHERE ($1::text IS NULL OR c.salesperson_id = $1)
           AND ($2::text IS NULL OR lower(c.area) = lower($2)) AND ($3::text IS NULL OR c.status = $3)
         ORDER BY c.updated_at DESC LIMIT 500`,
        [visible(seller), area ?? null, status ?? null],
    )).rows.map(shape)),

    create: (seller, fields) => onePerPhone(() => plain(async (client) => {
        const phone = phoneFor(fields.country, fields.contactPhone);
        const { rows: [made] } = await client.query(
            `INSERT INTO customers (business_name, industry, contact_name, contact_phone, country, area, notes, status, salesperson_id, created_by, next_visit_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10) RETURNING id`,
            [fields.businessName, fields.industry, fields.contactName, phone, fields.country, fields.area,
                fields.notes ?? '', fields.status ?? 'visited', seller.userId, fields.nextVisitAt ?? null],
        );
        await salesLog.record(client, seller.userId, 'customer.added', made.id);
        return read(client, made.id);
    })),

    update: (seller, id, changes) => onePerPhone(() => plain(async (client) => {
        const row = await load(client, seller, id, { forUpdate: true });
        if (changes.status && row.status === 'joined') throw conflict('This business has joined. Its status stays as it is.');
        if (changes.salespersonId && !seller.isOperator) throw forbidden('Only platform staff can move a business to someone else.');
        if (changes.salespersonId) {
            const { rowCount } = await client.query(
                'SELECT 1 FROM salespeople WHERE user_id = $1 AND removed_at IS NULL', [changes.salespersonId],
            );
            if (!rowCount) throw badRequest('Choose someone on the sales team.');
            // A link made by the previous person must not outlive the handover.
            await client.query(
                `UPDATE invitations SET revoked_by = $2, revoked_at = now() WHERE customer_id = $1 AND ${invitations.PENDING}`,
                [id, seller.userId],
            );
        }
        const next = {
            status: changes.status ?? row.status,
            notes: changes.notes ?? row.notes,
            area: changes.area ?? row.area,
            contact_name: changes.contactName ?? row.contact_name,
            contact_phone: changes.contactPhone === undefined ? row.contact_phone : phoneFor(row.country, changes.contactPhone),
            salesperson_id: changes.salespersonId ?? row.salesperson_id,
            next_visit_at: changes.nextVisitAt === undefined ? row.next_visit_at : changes.nextVisitAt,
        };
        const keys = Object.keys(next);
        await client.query(
            `UPDATE customers SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`,
            [id, ...keys.map((k) => next[k])],
        );
        await salesLog.record(client, seller.userId, 'customer.updated', id, { fields: Object.keys(changes) });
        return read(client, id);
    })),

    /** A new link replaces any earlier one, so only the latest works. */
    invite: (seller, id) => plain(async (client) => {
        const row = await load(client, seller, id, { forUpdate: true });
        if (row.status === 'joined') throw conflict('This business already has an account.');
        await client.query(
            `UPDATE invitations SET revoked_by = $2, revoked_at = now() WHERE customer_id = $1 AND ${invitations.PENDING}`,
            [id, seller.userId],
        );
        const made = await invitations.insert(client, seller.userId, { kind: 'customer', customerId: id });
        await client.query(`UPDATE customers SET status = 'interested', updated_at = now() WHERE id = $1`, [id]);
        await salesLog.record(client, seller.userId, 'customer.invited', id);
        return made;
    }),
};

const SAMPLE_LEADS = [
    ['Sample contact 1', 'new'], ['Sample contact 2', 'new'], ['Sample contact 3', 'new'],
];

const SAMPLE_HOMES = [
    ['A-101', '1bhk', '420.00', '3200000'], ['A-102', '2bhk', '640.00', '4800000'], ['A-201', '2bhk', '655.00', '5100000'],
    ['B-301', '3bhk', '920.00', '7600000'], ['S-01', 'shop', '210.00', '2900000'],
];

/** An invented project so that a practice account has something to show and to quote. */
async function sampleHomes(workspace, actorId) {
    const project = await projects.create(workspace.id, actorId, { name: 'Sample Heights (invented)' });
    await inventory.describe(workspace, actorId, project.id, {
        city: 'Sample City', locality: 'Sample Road', registrationNumber: '', possessionNote: '',
        description: 'An invented project for practice. These homes and prices are not real.',
    });
    const made = [];
    for (const [code, configuration, areaSqft, price] of SAMPLE_HOMES) {
        made.push(await inventory.add(workspace, actorId, project.id, {
            code, configuration, areaSqft, price, currency: 'INR', floor: '', note: 'Invented sample',
        }));
    }
    await inventory.approve(workspace, actorId, { unitIds: made.map((u) => u.id), approved: true });
}

const demoDetails = (config, label) => ({
    ...config,
    businessInfo: config.businessInfo || `This is a practice account for showing how an assistant serves a ${label.toLowerCase()}. It is not a real business.`,
    instructions: config.instructions || 'Greet the caller, find out what they need, and note their name and a good time to call back.',
    escalationRules: config.escalationRules || 'Hand over to a person when the caller asks for one or when you do not know the answer.',
    afterHoursMessage: config.afterHoursMessage || 'We are closed just now. Please leave your name and we will call you back.',
});

/**
 * A practice account with a ready agent and invented contacts. It is marked as a demo,
 * which stops any call or message to those contacts.
 */
async function demo(seller, industry) {
    const { label, template } = INDUSTRIES[industry];
    const existing = await plain(async (client) => (await client.query(
        'SELECT workspace_id FROM demo_accounts WHERE user_id = $1 AND industry = $2', [seller.userId, industry],
    )).rows[0]);
    if (existing) return { workspaceId: existing.workspace_id, created: false };

    const id = randomUUID();
    await transaction({ 'app.current_tenant': id }, async (client) => {
        await workspaces.insert(client, id, seller.userId, { name: `Demo: ${label}`, ownerUserId: seller.userId, industry, isDemo: true });
        const { rowCount } = await client.query(
            'INSERT INTO demo_accounts (user_id, industry, workspace_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
            [seller.userId, industry, id],
        );
        // Two taps on the button: the second one rolls back and finds the first.
        if (!rowCount) throw conflict('That demo is already being set up.');
        for (const [index, [fullName, status]] of SAMPLE_LEADS.entries()) {
            await client.query(
                `INSERT INTO leads (tenant_id, full_name, email, source, status, created_by)
                 VALUES ($1, $2, $3, 'Demo sample', $4, $5)`,
                [id, fullName, `sample${index + 1}@example.com`, status, seller.userId],
            );
        }
        await salesLog.record(client, seller.userId, 'demo.created', id, { industry });
    });

    const workspace = await workspaces.membership(id, seller.userId);
    const name = 'Lakshmi';
    const made = await agents.create(workspace, seller.userId, { template, name });
    const saved = await agents.save(workspace, seller.userId, made.id, {
        revision: made.revision, name, config: demoDetails(fromTemplate(template, workspace.name), label),
    });
    await agents.publish(workspace, seller.userId, saved.id, { revision: saved.revision });
    if (industry === 'real_estate') await sampleHomes(workspace, seller.userId);
    return { workspaceId: id, created: true };
}

const people = {
    list: () => plain(async (client) => ({
        people: (await client.query(
            `SELECT s.user_id AS "userId", s.name, s.areas,
                    count(c.id)::int AS businesses, count(c.id) FILTER (WHERE c.status = 'joined')::int AS joined
             FROM salespeople s LEFT JOIN customers c ON c.salesperson_id = s.user_id
             WHERE s.removed_at IS NULL GROUP BY s.user_id ORDER BY lower(s.name)`,
        )).rows,
        invitations: (await client.query(
            `SELECT id, person_name AS name, areas, expires_at AS "expiresAt" FROM invitations
             WHERE kind = 'salesperson' AND ${invitations.PENDING} ORDER BY created_at DESC`,
        )).rows,
    })),

    invite: (actorId, { name, areas }) => plain(async (client) => {
        const made = await invitations.insert(client, actorId, { kind: 'salesperson', personName: name, areas });
        await salesLog.record(client, actorId, 'salesperson.invited', made.id, { areas });
        return made;
    }),

    revoke: (actorId, id) => plain(async (client) => {
        const { rowCount } = await client.query(
            `UPDATE invitations SET revoked_by = $2, revoked_at = now()
             WHERE id = $1 AND kind = 'salesperson' AND ${invitations.PENDING}`,
            [id, actorId],
        );
        if (!rowCount) throw notFound('Invitation');
        await salesLog.record(client, actorId, 'salesperson.invitation_revoked', id);
        return { id };
    }),

    setAreas: (actorId, userId, areas) => plain(async (client) => {
        const { rowCount } = await client.query(
            'UPDATE salespeople SET areas = $2 WHERE user_id = $1 AND removed_at IS NULL', [userId, areas],
        );
        if (!rowCount) throw notFound('Salesperson');
        await salesLog.record(client, actorId, 'salesperson.areas', userId, { areas });
        return { userId, areas };
    }),

    /** Their businesses stay on the list so that someone else can be given them. */
    remove: (actorId, userId) => plain(async (client) => {
        const { rowCount } = await client.query(
            'UPDATE salespeople SET removed_by = $2, removed_at = now() WHERE user_id = $1 AND removed_at IS NULL',
            [userId, actorId],
        );
        if (!rowCount) throw notFound('Salesperson');
        await client.query(
            `UPDATE invitations SET revoked_by = $2, revoked_at = now()
             WHERE created_by = $1 AND kind = 'customer' AND ${invitations.PENDING}`,
            [userId, actorId],
        );
        await salesLog.record(client, actorId, 'salesperson.removed', userId);
        return { userId };
    }),
};

module.exports = { load, find, options, customers, demo, people };
