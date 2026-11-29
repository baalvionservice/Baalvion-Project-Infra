'use strict';
// What each platform accepts, with where the figure came from. "official" was read in the
// platform's own developer documentation; "secondary" was not, and should be confirmed before the
// platform is connected. Checked 2026-11-30.

const CHECKED = '2026-11-30';

const PLATFORMS = {
    instagram: {
        name: 'Instagram', bodyMax: 2200, titleMax: null, hashtagMax: 5, mediaMin: 1, mediaMax: 10, accepts: ['image', 'video'],
        basis: 'secondary', note: 'Meta\'s API reference still mentions 30 hashtags; other sources say the limit is 5 since December 2025.',
    },
    facebook: { name: 'Facebook Page', bodyMax: 63206, titleMax: null, hashtagMax: null, mediaMin: 0, mediaMax: 10, accepts: ['image', 'video'], basis: 'secondary' },
    youtube: {
        name: 'YouTube', bodyMax: 5000, bodyBytes: true, titleMax: 100, titleRequired: true, hashtagMax: null, mediaMin: 1, mediaMax: 1, accepts: ['video'],
        basis: 'official', note: 'The description limit counts bytes, and < and > are not allowed.',
    },
    tiktok: {
        name: 'TikTok', bodyMax: 2200, titleMax: null, hashtagMax: null, mediaMin: 1, mediaMax: 1, accepts: ['video'],
        basis: 'official', note: 'Limits are for video posts. Photo posts differ and are not prepared here yet.',
    },
    linkedin: { name: 'LinkedIn', bodyMax: 3000, titleMax: null, hashtagMax: null, mediaMin: 0, mediaMax: 9, accepts: ['image', 'video'], basis: 'secondary' },
    x: { name: 'X', bodyMax: 280, titleMax: null, hashtagMax: null, mediaMin: 0, mediaMax: 4, accepts: ['image', 'video'], basis: 'secondary', note: 'Standard accounts. Links count as a fixed length that we do not model.' },
    pinterest: { name: 'Pinterest', bodyMax: 500, titleMax: 100, hashtagMax: null, mediaMin: 1, mediaMax: 1, accepts: ['image', 'video'], basis: 'secondary' },
};

// No platform has an API integration. When one is built it registers here with connect() and
// publish(); until then every due post is handed back to the customer to publish.
const PUBLISHERS = {};

const list = () => Object.entries(PLATFORMS).map(([id, p]) => ({ id, ...p, checkedAt: CHECKED, connectable: Boolean(PUBLISHERS[id]) }));
const get = (id) => (PLATFORMS[id] ? { id, ...PLATFORMS[id] } : null);
const publisher = (id) => PUBLISHERS[id] || null;

// The text as it would be pasted: caption, then hashtags on their own line.
const compose = (body, hashtags) => [body?.trim(), (hashtags || []).map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');

// -> list of problems that would stop this post on this platform.
function check(platformId, { title, body, hashtags, media }) {
    const p = PLATFORMS[platformId];
    if (!p) return ['Unknown platform.'];
    const out = [];
    const text = compose(body, hashtags);
    const length = p.bodyBytes ? Buffer.byteLength(text) : text.length;
    if (length > p.bodyMax) out.push(`Text is ${length} ${p.bodyBytes ? 'bytes' : 'characters'}; the limit is ${p.bodyMax}.`);
    if (p.titleRequired && !title?.trim()) out.push('A title is required.');
    if (p.titleMax && title && title.length > p.titleMax) out.push(`Title is ${title.length} characters; the limit is ${p.titleMax}.`);
    const inline = (body || '').match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length || 0;
    const tags = (hashtags?.length || 0) + inline;
    if (p.hashtagMax !== null && tags > p.hashtagMax) out.push(`${tags} hashtags; the limit is ${p.hashtagMax}.`);
    if (media.length < p.mediaMin) out.push(p.accepts.length === 1 ? `Needs a ${p.accepts[0]}.` : 'Needs an image or video.');
    if (media.length > p.mediaMax) out.push(`Takes at most ${p.mediaMax} file${p.mediaMax === 1 ? '' : 's'}.`);
    for (const m of media) if (!p.accepts.includes(m.kind)) { out.push(`Does not take ${m.kind} files.`); break; }
    if (p.bodyBytes && /[<>]/.test(text)) out.push('The characters < and > are not allowed.');
    return out;
}

module.exports = { list, get, publisher, check, compose, CHECKED };
