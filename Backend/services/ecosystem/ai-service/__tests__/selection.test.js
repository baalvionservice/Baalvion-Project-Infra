'use strict';
const { rank, explain } = require('../selection/rank');
const { db, store, providers, resetSchema, openForCustomers, makeUser } = require('./helpers');
const selection = require('../service/selection');

const candidate = (id, { tier = 'quality', credits, score = null, seconds = null, successRate = null, priority = 10, sort = 1 }) => ({
    model: { id, name: id, tier, sort, family: id }, credits, priority,
    quality: { score }, seconds: { value: seconds, measured: seconds !== null }, successRate,
});

describe('ranking', () => {
    const set = [candidate('cheap', { tier: 'fast', credits: 1 }), candidate('middle', { credits: 5 }), candidate('top', { tier: 'premium', credits: 8 })];

    test('lowest cost takes the cheapest', () => expect(rank(set, 'lowest_cost').list[0].model.id).toBe('cheap'));

    test('best quality uses the catalogue tier when there are no benchmarks, and says so', () => {
        const r = rank(set, 'best_quality');
        expect(r.list[0].model.id).toBe('top');
        expect(r.qualityBasis).toBe('catalogue_tier');
        expect(explain('best_quality', r, r.list[0], {})).toMatch(/not a benchmark/);
    });

    test('benchmark scores are used only when every candidate has one', () => {
        const scored = [candidate('a', { tier: 'premium', credits: 8, score: 60 }), candidate('b', { tier: 'fast', credits: 1, score: 90 })];
        expect(rank(scored, 'best_quality').list[0].model.id).toBe('b');
        const partial = [scored[1], candidate('c', { tier: 'premium', credits: 8 })];
        expect(rank(partial, 'best_quality').qualityBasis).toBe('catalogue_tier');
    });

    test('auto leaves out speed and reliability unless every candidate has them measured', () => {
        expect(rank(set, 'auto').signals).toEqual(['quality', 'cost']);
        const measured = [candidate('a', { credits: 2, seconds: 5, successRate: 1 }), candidate('b', { credits: 2, seconds: 50, successRate: 0.5 })];
        const r = rank(measured, 'auto');
        expect(r.signals).toEqual(['quality', 'cost', 'speed', 'reliability']);
        expect(r.list[0].model.id).toBe('a');
    });
});

describe('selecting from the registry', () => {
    let userId;
    const resolveMedia = async () => ({});
    const ask = (extra) => selection.recommend(userId, { task: 'text_to_image', params: { prompt: 'a lighthouse' }, channel: 'app', resolveMedia, ...extra });

    beforeAll(async () => {
        process.env.FAL_KEY = 'test';
        process.env.REPLICATE_API_TOKEN = 'test';
        process.env.RUNWARE_API_KEY = 'test';
        await resetSchema();
        userId = await makeUser();
    });
    afterAll(() => db.pool.end());

    test('with nothing permitted it still compares, and says nothing can run', async () => {
        const r = await ask({ mode: 'lowest_cost' });
        expect(r.canGenerate).toBe(false);
        expect(r.recommended.available).toBe(false);
        expect(r.explanation).toMatch(/nothing can be generated/);
        expect(r.candidates.length).toBeGreaterThan(2);
        await expect(selection.choose(userId, { task: 'text_to_image', params: { prompt: 'x' }, channel: 'app', resolveMedia }))
            .rejects.toMatchObject({ code: 'NO_MODEL_AVAILABLE' });
    });

    test('chooses by mode among available models and keeps within the budget', async () => {
        await openForCustomers();
        const cheap = await ask({ mode: 'lowest_cost' });
        const best = await ask({ mode: 'best_quality' });
        expect(cheap.canGenerate).toBe(true);
        expect(best.recommended.credits).toBeGreaterThan(cheap.recommended.credits);
        expect(best.recommended.tier).toBe('premium');
        const capped = await ask({ mode: 'best_quality', maxCredits: cheap.recommended.credits });
        expect(capped.recommended.credits).toBeLessThanOrEqual(cheap.recommended.credits);
        expect(capped.candidates.some((c) => /over your limit/.test(c.excludedBecause || ''))).toBe(true);
    });

    test('a model that lacks a requested setting is ruled out with the reason', async () => {
        const r = await ask({ params: { prompt: 'x', negative_prompt: 'blur' } });
        const without = r.candidates.filter((c) => /does not support "negative prompt"/.test(c.excludedBecause || ''));
        expect(without.length).toBeGreaterThan(0);
        expect(without.every((c) => !c.available)).toBe(true);
    });

    test('says when no benchmark data exists', async () => {
        const r = await ask({});
        expect(r.qualityBasis).toBe('catalogue_tier');
        expect(r.notes.join(' ')).toMatch(/No benchmark data/);
        expect(r.candidates.every((c) => c.quality.score === null)).toBe(true);
    });

    test('saved preferences apply when the request does not say', async () => {
        await selection.savePreferences(userId, { mode: 'lowest_cost', maxCredits: 3, excludedProviders: ['runware'] });
        const r = await ask({});
        expect(r.mode).toBe('lowest_cost');
        expect(r.maxCredits).toBe(3);
        expect(r.candidates.filter((c) => c.provider.id === 'runware').every((c) => c.excludedBecause === 'you excluded this provider')).toBe(true);
        expect(r.recommended.provider.id).not.toBe('runware');
        await selection.savePreferences(userId, { mode: 'auto' });
    });

    test('fallbacks stay on the same model and never cost more', async () => {
        store.invalidate();
        providers.invalidate();
        const r = await selection.choose(userId, { task: 'text_to_image', mode: 'lowest_cost', params: { prompt: 'x' }, channel: 'app', resolveMedia });
        for (const f of r.fallbacks) {
            expect(f.model.family).toBe(r.chosen.model.family);
            expect(f.quote.credits).toBeLessThanOrEqual(r.chosen.quote.credits);
        }
        expect(r.routing.requested).toBe('auto');
    });
});
