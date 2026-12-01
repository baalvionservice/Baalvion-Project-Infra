'use strict';
// Automatic content check using OpenAI's moderation endpoint, which is free but needs a key.
// Off until an administrator turns it on. While on, content that cannot be checked is refused.
const settings = require('./settings');
const providers = require('./providers');
const openai = require('../providers/openai');
const { AppError } = require('../utils/errors');

// Refused outright. Anything else the classifier flags (for example violence in a story) is allowed
// and left to the report queue.
const REFUSED = ['sexual', 'sexual/minors', 'self-harm/intent', 'self-harm/instructions', 'violence/graphic', 'hate/threatening', 'harassment/threatening', 'illicit/violent'];

const enabled = async () => (await settings.get('content_classifier')) === 'openai';

async function check(input) {
    let result;
    try {
        const { values } = await providers.credentials('openai');
        result = await openai.moderate(values, input);
    } catch (err) {
        console.error(JSON.stringify({ evt: 'moderation.classifier_unavailable', msg: err.message }));
        throw new AppError('CHECK_UNAVAILABLE', 'Content cannot be checked right now. Please try again shortly.', 503);
    }
    const hits = REFUSED.filter((c) => result.categories?.[c]);
    if (hits.length) {
        console.warn(JSON.stringify({ evt: 'moderation.refused', categories: hits }));
        throw new AppError('CONTENT_NOT_ALLOWED', 'This content is not allowed by our content rules.', 400);
    }
}

async function text(value) {
    if (!value.trim() || !(await enabled())) return;
    await check(value.slice(0, 30_000));
}

async function image(buffer, contentType) {
    if (!(await enabled())) return;
    // The endpoint takes images up to 20 MB; our own upload limit is below that.
    await check([{ type: 'image_url', image_url: { url: `data:${contentType};base64,${buffer.toString('base64')}` } }]);
}

module.exports = { enabled, text, image, REFUSED };
