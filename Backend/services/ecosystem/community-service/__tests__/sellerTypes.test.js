'use strict';
const mockRows = new Map();
jest.mock('../models', () => ({
    SellerTypeSetting: {
        findAll: jest.fn(async () => [...mockRows.values()]),
        findOrCreate: jest.fn(async ({ where, defaults }) => {
            if (mockRows.has(where.type)) return [mockRows.get(where.type), false];
            const row = { ...defaults, updatedAt: new Date(), update: async function (p) { Object.assign(this, p); } };
            mockRows.set(where.type, row);
            return [row, true];
        }),
    },
}));
const svc = require('../service/sellerTypeService');

beforeEach(() => { mockRows.clear(); svc.clearCache(); });

describe('seller types', () => {
    test('all four are open when nothing has been set', async () => {
        const all = await svc.list();
        expect(all.map((r) => r.type)).toEqual(['channels', 'products', 'tickets', 'classes']);
        expect(all.every((r) => r.enabled)).toBe(true);
        await expect(svc.assertOpen('channels')).resolves.toBeUndefined();
        expect(await svc.publicStatus()).toEqual({ channels: { open: true, note: '' }, products: { open: true, note: '' }, tickets: { open: true, note: '' }, classes: { open: true, note: '' } });
    });

    test('switching one off closes only that type, with the staff message', async () => {
        await svc.set('tickets', { enabled: false, note: 'Back in January' }, 'staff1');
        await expect(svc.assertOpen('tickets')).rejects.toMatchObject({ code: 'SELLER_TYPE_CLOSED', statusCode: 403, message: 'Back in January' });
        await expect(svc.assertOpen('channels')).resolves.toBeUndefined();
        expect((await svc.publicStatus()).tickets).toEqual({ open: false, note: 'Back in January' });
    });

    test('a closed type with no message gets a plain default', async () => {
        await svc.set('classes', { enabled: false }, 'staff1');
        await expect(svc.assertOpen('classes')).rejects.toThrow(/not taking new sellers/);
    });

    test('switching back on opens it and hides the old message', async () => {
        await svc.set('products', { enabled: false, note: 'Paused' }, 'staff1');
        await svc.set('products', { enabled: true, note: 'Paused' }, 'staff2');
        await expect(svc.assertOpen('products')).resolves.toBeUndefined();
        expect((await svc.publicStatus()).products).toEqual({ open: true, note: '' });
        expect((await svc.list()).find((r) => r.type === 'products').updatedBy).toBe('staff2');
    });

    test('an unknown type is refused and nothing is stored', async () => {
        await expect(svc.set('guns', { enabled: false }, 'staff1')).rejects.toMatchObject({ statusCode: 404 });
        expect(mockRows.size).toBe(0);
    });

    test('a settings failure never blocks a seller', async () => {
        const db = require('../models');
        db.SellerTypeSetting.findAll.mockRejectedValueOnce(new Error('db down'));
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        await expect(svc.assertOpen('channels')).resolves.toBeUndefined();
        spy.mockRestore();
    });
});
