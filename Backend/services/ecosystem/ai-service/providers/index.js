'use strict';
// Every adapter exposes: isConfigured, submit(endpoint, input, {webhookUrl}),
// status(job), result(job), cancel(job). Jobs only ever talk to this module.
const fal = require('./fal');

const ADAPTERS = { fal };

function get(name) {
    const a = ADAPTERS[name];
    if (!a) throw new Error(`no adapter for provider "${name}"`);
    return a;
}

const isConfigured = (name) => Boolean(ADAPTERS[name]?.isConfigured());
const names = () => Object.keys(ADAPTERS);

module.exports = { get, isConfigured, names, ProviderError: fal.ProviderError };
