import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const config = require('../../config/appConfig');

const KEYS = ['NODE_ENV', 'FRONTEND_URL', 'FRONTEND_URL_GTI', 'FRONTEND_URL_CANWEMARRY', 'FRONTEND_URL_COMMUNITY', 'FRONTEND_URL_PROXY', 'AUTH_PORTAL_URL', 'INVITE_URL'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const set = (values) => KEYS.forEach((k) => { if (values[k] === undefined) delete process.env[k]; else process.env[k] = values[k]; });

describe('where emailed links land', () => {
    afterEach(() => set(saved));

    it('sends GTI verification and invitation links to the site that has those pages', () => {
        set({ NODE_ENV: 'production', FRONTEND_URL: 'https://baalvion.com' });
        expect(config.frontendUrlFor('gti')).toBe('https://trade.baalvion.com');
        expect(config.inviteBaseUrl()).toBe('https://trade.baalvion.com');
    });

    it('leaves other brands as they were', () => {
        set({ NODE_ENV: 'production', FRONTEND_URL: 'https://baalvion.com' });
        expect(config.frontendUrlFor('proxy')).toBe('https://baalvion.com');
        expect(config.frontendUrlFor(null)).toBe('https://baalvion.com');
    });

    it('lets the environment override both', () => {
        set({ NODE_ENV: 'production', FRONTEND_URL_GTI: 'https://staging.trade.example/', INVITE_URL: 'https://invite.example/' });
        expect(config.frontendUrlFor('gti')).toBe('https://staging.trade.example');
        expect(config.inviteBaseUrl()).toBe('https://invite.example');
    });

    it('sends a verification link to a page that exists, for every brand', () => {
        set({ NODE_ENV: 'production', FRONTEND_URL: 'https://baalvion.com' });
        expect(config.verifyUrlFor('gti', 't1')).toBe('https://trade.baalvion.com/verify-email?token=t1');
        expect(config.verifyUrlFor('community', 't1')).toBe('https://community.marketunderworld.com/auth/verify-email?token=t1');
        expect(config.verifyUrlFor('canwemarry', 't1')).toBe('https://canwemarry.baalvion.com/verify-email?token=t1');
        expect(config.verifyUrlFor('proxy', 't1')).toBe('https://auth.baalvion.com/verify-email?brand=proxy&token=t1');
        expect(config.verifyUrlFor(null, 't1')).toBe('https://auth.baalvion.com/verify-email?brand=baalvion&token=t1');
    });

    it('keeps a site\'s configured verification page', () => {
        set({ NODE_ENV: 'production', FRONTEND_URL_GTI: 'https://staging.trade.example/' });
        expect(config.verifyUrlFor('gti', 't1')).toBe('https://staging.trade.example/verify-email?token=t1');
    });

    it('keeps local links local outside production', () => {
        set({ NODE_ENV: 'test', FRONTEND_URL: 'http://localhost:9003' });
        expect(config.frontendUrlFor('gti')).toBe('http://localhost:9003');
        expect(config.inviteBaseUrl()).toBe('http://localhost:9003');
    });
});
