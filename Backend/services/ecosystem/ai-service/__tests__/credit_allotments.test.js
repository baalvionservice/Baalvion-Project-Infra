'use strict';
// The credit allotments that ship with a fresh install, and the way a later revision leaves
// administrators' own edits alone.
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./helpers');

const MIGRATION = fs.readFileSync(path.join(__dirname, '..', 'migrations', '027_credit_allotments.sql'), 'utf8').replace(/\bai\./g, `${db.schema}.`);

const plans = async () => Object.fromEntries((await db.query('SELECT code, monthly_credits, price_minor, features FROM plans')).rows.map((r) => [r.code, r]));
const packs = async () => Object.fromEntries((await db.query('SELECT code, credits, price_minor, name FROM credit_packs')).rows.map((r) => [r.code, r]));

beforeAll(async () => {
    // A clean install, with no fixture values pinned over the shipped ones.
    await db.pool.query(`DROP SCHEMA IF EXISTS ${db.schema} CASCADE`);
    await require('../migrate').up({ quiet: true });
});
afterAll(async () => { await db.pool.end(); });

describe('credit allotments', () => {
    test('a fresh install ships the revised plan credits and keeps every price', async () => {
        const p = await plans();
        expect(p.free.monthly_credits).toBe(10);
        expect(p.creator.monthly_credits).toBe(330);
        expect(p.pro.monthly_credits).toBe(990);
        expect(p.business.monthly_credits).toBe(3300);
        expect([p.creator, p.pro, p.business].map((x) => Number(x.price_minor))).toEqual([49900, 149900, 499900]);
    });

    test('a fresh install ships the revised pack credits and keeps every price', async () => {
        const k = await packs();
        expect([k.pack_500.credits, k.pack_2000.credits, k.pack_6000.credits]).toEqual([195, 660, 1790]);
        expect([k.pack_500, k.pack_2000, k.pack_6000].map((x) => Number(x.price_minor))).toEqual([29900, 99900, 269900]);
    });

    test('the wording shown to customers matches the numbers', async () => {
        const p = await plans();
        expect(p.free.features).toContain('10 credits every month');
        expect(p.creator.features).toContain('330 credits every month');
        expect(p.pro.features).toContain('990 credits every month');
        expect(p.business.features).toContain('3,300 credits every month');
        const k = await packs();
        expect([k.pack_500.name, k.pack_2000.name, k.pack_6000.name]).toEqual(['195 credits', '660 credits', '1,790 credits']);
        // No leftover old figure in any description.
        expect(JSON.stringify(Object.values(p).map((x) => x.features))).not.toMatch(/\b(600|2,000|7,000) credits/);
    });

    test('running the revision again changes nothing', async () => {
        const before = JSON.stringify([await plans(), await packs()]);
        await db.query(MIGRATION);
        expect(JSON.stringify([await plans(), await packs()])).toBe(before);
    });

    test('a figure an administrator already edited is left alone, an untouched one is revised', async () => {
        await db.query("UPDATE plans SET monthly_credits = 600 WHERE code IN ('creator', 'pro')");
        await db.query("UPDATE plans SET monthly_credits = 777 WHERE code = 'creator'");
        await db.query("UPDATE credit_packs SET credits = 2000 WHERE code = 'pack_2000'");
        await db.query("UPDATE credit_packs SET credits = 1234 WHERE code = 'pack_500'");
        await db.query(MIGRATION);
        const p = await plans();
        const k = await packs();
        expect(p.creator.monthly_credits).toBe(777);   // edited: kept
        expect(p.pro.monthly_credits).toBe(600);       // 600 is not the pro starting value: kept
        expect(k.pack_500.credits).toBe(1234);         // edited: kept
        expect(k.pack_2000.credits).toBe(660);         // still the starting value: revised
    });
});
