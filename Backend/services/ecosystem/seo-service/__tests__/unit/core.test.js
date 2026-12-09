'use strict';
const { generateKeyPairSync, createVerify } = require('node:crypto');
const { normaliseUrl } = require('../../service/sites');
const { runEngine } = require('../../service/engine');
const config = require('../../config/appConfig');
const auth = require('../../google/auth');
const google = require('../../google/api');

describe('site addresses', () => {
    test('are reduced to the public origin', () => {
        expect(normaliseUrl('Example.com/some/page?x=1')).toBe('https://example.com/');
    });
    test.each(['localhost', 'http://127.0.0.1', 'http://[::1]/', 'ftp://example.com', 'https://a:b@example.com', 'https://example.com:5432', 'http://2130706433'])(
        'refuses %s', (value) => expect(() => normaliseUrl(value)).toThrow(),
    );
});

describe('engine process', () => {
    const node = (code) => runEngine('https://example.com/', 1, { command: process.execPath, args: ['-e', code] });
    test('receives none of the service secrets', async () => {
        const result = await node('process.stdout.write(JSON.stringify({keys:Object.keys(process.env)}))');
        expect(result.keys).not.toEqual(expect.arrayContaining(['JWT_PUBLIC_KEY']));
        expect(result.keys).not.toEqual(expect.arrayContaining(['DB_PASSWORD']));
    });
    test('reports its own error', async () => {
        await expect(node('process.stdout.write(JSON.stringify({error:"no such host"}))')).rejects.toThrow('no such host');
    });
});

describe('site health', () => {
    const { score } = require('../../service/score');
    test('averages what each checked page keeps', () => {
        const result = score([{ url: 'a', severity: 'high' }, { url: 'a', severity: 'medium' }], ['a', 'b']);
        expect(result).toEqual({ score: 85, counts: { critical: 0, high: 1, medium: 1, low: 0 } });
    });
    test('has no score when nothing was checked', () => expect(score([], []).score).toBeNull());
});

describe('google', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
    afterEach(() => { config.google.keyJson = ''; auth.reset(); });

    test('says plainly when it is not connected', async () => {
        await expect(google.searchConsole('sc-domain:example.com', { fetcher: jest.fn() })).rejects.toThrow('not connected');
    });
    test('signs the token request and reads Search Console rows', async () => {
        config.google.keyJson = JSON.stringify({ client_email: 'bot@example.iam.gserviceaccount.com', private_key: privateKey });
        const fetcher = jest.fn(async (url, options) => {
            if (url.includes('oauth2')) {
                const [head, body, signature] = options.body.get('assertion').split('.');
                expect(createVerify('RSA-SHA256').update(`${head}.${body}`).verify(publicKey, signature, 'base64url')).toBe(true);
                return reply({ access_token: 't', expires_in: 3600 });
            }
            expect(options.headers.Authorization).toBe('Bearer t');
            return reply({ rows: [{ keys: ['k'], clicks: 2, impressions: 10, ctr: 0.2, position: 3.5 }] });
        });
        const result = await google.searchConsole('sc-domain:example.com', { fetcher });
        expect(result.queries).toEqual([{ key: 'k', clicks: 2, impressions: 10, ctr: 0.2, position: 3.5 }]);
    });
    test('explains a refused property', async () => {
        config.google.keyJson = JSON.stringify({ client_email: 'a@b.c', private_key: privateKey });
        const fetcher = async (url) => (url.includes('oauth2') ? reply({ access_token: 't' }) : reply({}, 403));
        await expect(google.analytics('123456', { fetcher })).rejects.toThrow('service account email');
    });
});
