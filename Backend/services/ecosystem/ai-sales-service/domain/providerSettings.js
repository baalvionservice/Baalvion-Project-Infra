'use strict';
// What the owner panel may set. Anything not listed stays a server setting: in particular the
// providers' own web addresses, so that a key can never be pointed somewhere else, and the
// release of calling beyond the test numbers.
const { normalizePhone } = require('./phone');

const GROUPS = [
    {
        id: 'exotel', label: 'Phone line (Exotel)', test: true,
        fields: [
            { name: 'EXOTEL_ACCOUNT_SID', label: 'Account SID', kind: 'text' },
            { name: 'EXOTEL_API_KEY', label: 'API key', kind: 'secret' },
            { name: 'EXOTEL_API_TOKEN', label: 'API token', kind: 'secret' },
            { name: 'EXOTEL_CALLER_ID', label: 'Number calls come from', kind: 'text' },
            { name: 'EXOTEL_FLOW_URL', label: 'Call flow address', kind: 'url' },
            { name: 'EXOTEL_STREAM_USER', label: 'Audio stream user name', kind: 'text', help: 'You choose it and enter the same in the Exotel flow' },
            { name: 'EXOTEL_STREAM_PASSWORD', label: 'Audio stream password', kind: 'secret', min: 12, help: 'At least 12 characters, the same as in the Exotel flow' },
        ],
    },
    {
        id: 'elevenlabs', label: 'Voice (ElevenLabs)', test: true,
        fields: [
            { name: 'ELEVENLABS_API_KEY', label: 'API key', kind: 'secret' },
            { name: 'ELEVENLABS_AGENT_ID', label: 'Agent ID', kind: 'text' },
            { name: 'ELEVENLABS_WEBHOOK_SECRET', label: 'Webhook secret', kind: 'secret' },
        ],
    },
    {
        id: 'calling', label: 'Calling',
        fields: [
            { name: 'VOICE_CALLS_ENABLED', label: 'Agent calling', kind: 'switch' },
            { name: 'VOICE_TEST_NUMBERS', label: 'Test numbers', kind: 'phones', help: 'Separate with commas. Only these can be rung until calling is released on the server' },
            { name: 'VOICE_PUBLIC_URL', label: 'Address the providers send results to', kind: 'url' },
            { name: 'VOICE_CALLBACK_SECRET', label: 'Result signing secret', kind: 'secret', min: 24, help: 'Any long random text, at least 24 characters' },
            { name: 'VOICE_MAX_CALL_SECONDS', label: 'Longest call, in seconds', kind: 'seconds' },
            { name: 'VOICE_LINES', label: 'Calls at the same time', kind: 'lines', help: 'What your Exotel and ElevenLabs plans allow together. 2 if empty' },
        ],
    },
    {
        id: 'email', label: 'Email (Amazon SES)', restart: true,
        fields: [
            { name: 'ALERT_EMAILS_ENABLED', label: 'Emails about urgent messages', kind: 'switch' },
            { name: 'AWS_ACCESS_KEY_ID', label: 'Access key ID', kind: 'secret' },
            { name: 'AWS_SECRET_ACCESS_KEY', label: 'Secret access key', kind: 'secret' },
            { name: 'AWS_REGION', label: 'Region', kind: 'region' },
            { name: 'SES_FROM_NOTIFICATIONS', label: 'Sender address', kind: 'email' },
        ],
    },
];

const FIELDS = new Map(GROUPS.flatMap((g) => g.fields).map((f) => [f.name, f]));

const CHECKS = {
    text: (v) => /^[\x21-\x7e]{1,200}$/.test(v) || 'No spaces, and 200 characters at most',
    secret: (v, f) => (/^[\x21-\x7e]{1,500}$/.test(v) && v.length >= (f.min ?? 8)) || `At least ${f.min ?? 8} characters, with no spaces`,
    url: (v) => (URL.canParse(v) && new URL(v).protocol === 'https:' && v.length <= 500) || 'A full address starting https://',
    switch: (v) => ['true', 'false'].includes(v) || 'On or off',
    seconds: (v) => (/^\d{2,4}$/.test(v) && +v >= 30 && +v <= 1800) || 'A number from 30 to 1800',
    lines: (v) => (/^\d{1,3}$/.test(v) && +v >= 1 && +v <= 200) || 'A number from 1 to 200',
    region: (v) => /^[a-z]{2}(-[a-z]+)+-\d$/.test(v) || 'A region such as ap-south-1',
    email: (v) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/i.test(v) || 'One email address',
    phones: (v) => {
        const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
        return (parts.length <= 50 && parts.every((p) => p.startsWith('+') && normalizePhone(p).ok)) || 'Full numbers with + and country code, 50 at most';
    },
};

/** The value as it will be stored, or a reason it cannot be. */
function check(name, raw) {
    const field = FIELDS.get(name);
    if (!field) return { problem: 'This setting cannot be changed here' };
    let value = String(raw).trim();
    if (field.kind === 'phones') value = value.split(',').map((s) => s.trim()).filter(Boolean).map((p) => (p.startsWith('+') ? normalizePhone(p).e164 ?? p : p)).join(',');
    const verdict = CHECKS[field.kind](value, field);
    return verdict === true ? { value } : { problem: verdict };
}

module.exports = { GROUPS, FIELDS, check };
