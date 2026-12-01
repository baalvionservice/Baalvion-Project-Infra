'use strict';
// Every adapter exposes: credentialSpec, outputHost, outputHeaders, supportsCancel, webhookUrl,
// billedUsdMicros, submit, status, result, cancel, test (and balance where the provider has one).
// One marked `direct` answers submit with the files themselves and has no status or result.
// Nothing outside providers/ knows a provider's request format.
const fal = require('./fal');
const replicate = require('./replicate');
const runware = require('./runware');
const openai = require('./openai');
const google = require('./google');
const runway = require('./runway');
const stability = require('./stability');
const bfl = require('./bfl');
const elevenlabs = require('./elevenlabs');
const anthropic = require('./anthropic');
const meshy = require('./meshy');
const deepgram = require('./deepgram');
const { ProviderError } = require('./base');

const ADAPTERS = { fal, replicate, runware, openai, google, runway, stability, bfl, elevenlabs, anthropic, meshy, deepgram };

const get = (name) => ADAPTERS[name] || null;
const names = () => Object.keys(ADAPTERS);

module.exports = { get, names, ProviderError };
