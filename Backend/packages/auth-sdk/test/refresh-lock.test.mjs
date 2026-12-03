// Two browser tabs renewing at once. auth-service rotates the renewal token on every use and
// treats a second use of one token as theft, ending the session — so tabs must take turns.
// Runs against the built package: `pnpm run build` first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGatewaySession } from '../dist/index.mjs';

// A browser's cookie jar and a server that applies the reuse rule.
function world() {
    const w = { cookie: 't1', valid: 't1', access: false, ended: false, issued: 1 };
    w.fetch = async (url) => {
        const path = String(url);
        const sent = w.cookie; // the cookie as it is when the request leaves
        await new Promise((r) => setTimeout(r, 20));
        if (path.endsWith('/auth/refresh')) {
            if (w.ended || sent !== w.valid) {
                w.ended = true;
                return new Response('{}', { status: 401 });
            }
            w.issued += 1;
            w.valid = `t${w.issued}`;
            w.cookie = w.valid;
            w.access = true;
            return new Response('{"ok":true}', { status: 200 });
        }
        const ok = w.access && !w.ended;
        return new Response(ok ? '{"user":{"userId":"u"}}' : '{}', { status: ok ? 200 : 401 });
    };
    return w;
}

// The Web Locks API, enough of it: one holder per name at a time.
function webLocks() {
    const tails = new Map();
    return {
        request(name, fn) {
            const next = (tails.get(name) || Promise.resolve()).then(() => fn());
            tails.set(name, next.catch(() => {}));
            return next;
        },
    };
}

async function twoTabs(locks) {
    const w = world();
    const saved = { fetch: globalThis.fetch, navigator: globalThis.navigator };
    globalThis.fetch = w.fetch;
    Object.defineProperty(globalThis, 'navigator', { value: locks ? { locks } : {}, configurable: true });
    try {
        // Separate sessions, as separate tabs have, sharing one cookie jar.
        const tabs = [createGatewaySession({ gatewayUrl: '/bff' }), createGatewaySession({ gatewayUrl: '/bff' })];
        const sessions = await Promise.all(tabs.map((t) => t.getSession(true)));
        return { w, signedIn: sessions.map((s) => s.authenticated) };
    } finally {
        globalThis.fetch = saved.fetch;
        Object.defineProperty(globalThis, 'navigator', { value: saved.navigator, configurable: true });
    }
}

test('with cross-tab locks both tabs stay signed in and the session survives', async () => {
    const { w, signedIn } = await twoTabs(webLocks());
    assert.deepEqual(signedIn, [true, true]);
    assert.equal(w.ended, false);
});

test('a browser without Web Locks still renews, one tab at a time being all it can promise', async () => {
    const w = world();
    const saved = globalThis.fetch;
    const nav = globalThis.navigator;
    globalThis.fetch = w.fetch;
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
    try {
        const s = await createGatewaySession({ gatewayUrl: '/bff' }).getSession(true);
        assert.equal(s.authenticated, true);
    } finally {
        globalThis.fetch = saved;
        Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
    }
});
