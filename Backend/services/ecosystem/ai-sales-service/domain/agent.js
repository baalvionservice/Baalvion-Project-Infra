'use strict';
const { z } = require('zod');
const { USE_CASES, LANGUAGES } = require('./compliance');

const DIRECTIONS = ['inbound', 'outbound', 'both'];
const LANGUAGE_NAME = { hi: 'Hindi', mr: 'Marathi', en: 'English', hinglish: 'Hinglish' };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Applied to every agent after the customer's own wording, and not editable by them. */
const PLATFORM_RULES = [
    'Introduce yourself by your name, as the assistant of the business.',
    'If the caller asks whether you are a person, a recording or a computer, say truthfully that you are an automated assistant. Never claim to be human.',
    'Use only the facts given here. If something is not covered, say you do not know and offer a follow-up. Never make up prices, availability, offers or promises.',
    'If the caller asks you to stop calling, agree, apologise for the interruption and end the call.',
    'Never ask for a one-time password, PIN, card number or bank password.',
    'If the caller asks for a person, follow the handover rules.',
];

const text = (max) => z.string().trim().max(max).default('');
const required = (max) => z.string().trim().min(1).max(max);
const list = (shape, max) => z.array(z.object(shape).strict()).max(max).default([]);
const unique = (values) => new Set(values).size === values.length;

const configSchema = z.object({
    useCase: z.enum(USE_CASES),
    assistantName: required(40),
    direction: z.enum(DIRECTIONS),
    languages: z.array(z.enum(LANGUAGES)).max(LANGUAGES.length).refine(unique, 'Each once').default([]),
    greetings: z.object(Object.fromEntries(LANGUAGES.map((l) => [l, z.string().trim().max(500).optional()]))).strict().default({}),
    voiceStyle: text(200),
    personality: text(1000),
    businessInfo: text(4000),
    products: list({ name: required(120), details: text(1000), price: text(200) }, 30),
    instructions: text(4000),
    faqs: list({ question: required(300), answer: required(1000) }, 40),
    objections: list({ objection: required(300), response: required(1000) }, 30),
    qualification: list({ question: required(300), required: z.boolean() }, 20),
    bookingRules: text(2000),
    escalationRules: text(2000),
    transferNumber: text(30),
    hours: z.object({
        startMinute: z.number().int().min(0).max(1439),
        endMinute: z.number().int().min(1).max(1440),
        days: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine(unique, 'Each day once'),
    }).strict().refine((h) => h.startMinute < h.endMinute, 'Closing must be after opening'),
    afterHoursMessage: text(500),
    restrictions: z.array(required(300)).max(30).default([]),
}).strict();

const roundTheClock = ({ startMinute, endMinute, days }) => startMinute === 0 && endMinute === 1440 && days.length === 7;
const answersCalls = (config) => config.direction !== 'outbound';

/** What must be written before a version can be published. */
function missingForPublish(config) {
    const missing = [];
    if (!config.languages.length) missing.push('At least one language');
    for (const language of config.languages) {
        if (!config.greetings[language]) missing.push(`A greeting in ${LANGUAGE_NAME[language]}`);
    }
    if (!config.businessInfo) missing.push('Information about the business');
    if (!config.instructions) missing.push('Instructions');
    if (!config.escalationRules) missing.push('Handover rules');
    if (answersCalls(config) && !roundTheClock(config.hours) && !config.afterHoursMessage) {
        missing.push('A message for calls outside working hours');
    }
    return missing;
}

const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const section = (title, body) => (body ? `## ${title}\n${body}` : null);
const bullets = (items) => items.map((item) => `- ${item}`).join('\n');

/** The instructions a voice provider will be given. Plain assembly: nothing is generated. */
function composeBrief(config, { businessName, timezone }) {
    const direction = { inbound: 'You answer incoming calls.', outbound: 'You make outgoing calls.', both: 'You make and answer calls.' };
    const languages = config.languages.map((l) => LANGUAGE_NAME[l]).join(', ');
    const hours = roundTheClock(config.hours)
        ? 'All day, every day.'
        : `${config.hours.days.slice().sort().map((d) => WEEKDAYS[d]).join(', ')}, ${clock(config.hours.startMinute)} to ${clock(config.hours.endMinute)} (${timezone}).`;
    return [
        `You are ${config.assistantName}, the voice assistant of ${businessName}. ${direction[config.direction]}`,
        section('Languages', languages && `Speak ${languages}. Answer in whichever of these the caller uses.`),
        section('Greeting', bullets(config.languages.filter((l) => config.greetings[l]).map((l) => `${LANGUAGE_NAME[l]}: ${config.greetings[l]}`))),
        section('Manner', [config.personality, config.voiceStyle && `Voice: ${config.voiceStyle}`].filter(Boolean).join('\n')),
        section('About the business', config.businessInfo),
        section('Products and prices', bullets(config.products.map((p) => [
            p.name, p.details, p.price ? `Price: ${p.price}` : 'No price listed; do not quote one.',
        ].filter(Boolean).join(' | ')))),
        section('What to do', config.instructions),
        section('Questions to ask', bullets(config.qualification.map((q) => `${q.question}${q.required ? '' : ' (if the conversation allows)'}`))),
        section('Common questions', config.faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n')),
        section('Objections', bullets(config.objections.map((o) => `If they say "${o.objection}": ${o.response}`))),
        section('Booking', config.bookingRules),
        section('Handover to a person', config.escalationRules),
        section('Working hours', [hours, config.afterHoursMessage && `Outside these hours say: ${config.afterHoursMessage}`].filter(Boolean).join('\n')),
        section('Do not', bullets(config.restrictions)),
        section('Rules that override everything above', bullets(PLATFORM_RULES)),
    ].filter(Boolean).join('\n\n');
}

/** Where an agent stands, from what is stored on its row. */
function statusOf({ archived_at: archivedAt, published_version: version, published_revision: published, revision }) {
    if (archivedAt) return 'archived';
    if (!version) return 'draft';
    return published === revision ? 'published' : 'changed';
}

module.exports = { DIRECTIONS, PLATFORM_RULES, configSchema, missingForPublish, composeBrief, statusOf };
