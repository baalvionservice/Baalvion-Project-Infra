'use strict';
// Every adapter exposes: credentialSpec, outputHost, outputHeaders, supportsCancel, webhookUrl,
// billedUsdMicros, submit, status, result, cancel, test (and balance where the provider has one).
// Nothing outside providers/ knows a provider's request format.
const fal = require('./fal');
const replicate = require('./replicate');
const runware = require('./runware');
const { ProviderError } = require('./base');

const ADAPTERS = { fal, replicate, runware };

const get = (name) => ADAPTERS[name] || null;
const names = () => Object.keys(ADAPTERS);

module.exports = { get, names, ProviderError };
