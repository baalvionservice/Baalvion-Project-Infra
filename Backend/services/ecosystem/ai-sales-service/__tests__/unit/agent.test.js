'use strict';
const { configSchema, missingForPublish, composeBrief, statusOf, PLATFORM_RULES } = require('../../domain/agent');
const { TEMPLATES, fromTemplate } = require('../../domain/agentTemplates');

const filled = (template = 'sales', extra = {}) => ({
    ...fromTemplate(template, 'Test Homes'),
    businessInfo: 'We sell invented flats.',
    instructions: 'Ask what they need.',
    afterHoursMessage: 'We are closed. We will call back.',
    ...extra,
});
const context = { businessName: 'Test Homes', timezone: 'Asia/Kolkata' };

describe('agent templates', () => {
    test('cover the kinds of agent asked for and each is a valid draft', () => {
        expect(Object.keys(TEMPLATES).sort()).toEqual(
            ['appointment', 'clinic', 'ecommerce', 'hospital', 'lead_qualification', 'real_estate', 'receptionist', 'sales', 'support', 'womens_clinic']);
        for (const id of Object.keys(TEMPLATES)) expect(configSchema.safeParse(fromTemplate(id, 'Test Homes')).error).toBeUndefined();
    });

    test('state no facts about the business, so none can be published untouched', () => {
        for (const id of Object.keys(TEMPLATES)) {
            const config = fromTemplate(id, 'Test Homes');
            expect(config.products).toEqual([]);
            expect(missingForPublish(config)).toContain('Information about the business');
        }
    });

    test('introduce Lakshmi in Hindi, English and Hinglish', () => {
        for (const id of Object.keys(TEMPLATES)) {
            const { assistantName, languages, greetings } = fromTemplate(id, 'Test Homes');
            expect(assistantName).toBe('Lakshmi');
            expect(languages).toEqual(['hi', 'en', 'hinglish']);
            expect(greetings.hi).toContain('लक्ष्मी');
            for (const language of ['en', 'hinglish']) expect(greetings[language]).toMatch(/Lakshmi.*Test Homes/);
        }
    });

    test('give a fresh copy every time', () => {
        fromTemplate('sales', 'A').qualification.push({ question: 'x', required: true });
        expect(fromTemplate('sales', 'A').qualification).toHaveLength(3);
    });
});

describe('publishing rules', () => {
    test('a filled outbound agent is complete', () => {
        expect(missingForPublish(filled())).toEqual([]);
    });

    test('every chosen language needs its own greeting', () => {
        expect(missingForPublish(filled('sales', { languages: ['en', 'hi', 'mr'], greetings: { en: 'Hello.' } })))
            .toEqual(['A greeting in Hindi', 'A greeting in Marathi']);
    });

    test('an agent that answers calls needs words for when the business is closed', () => {
        const inbound = filled('receptionist', { afterHoursMessage: '' });
        expect(missingForPublish(inbound)).toEqual(['A message for calls outside working hours']);
        const always = { startMinute: 0, endMinute: 1440, days: [0, 1, 2, 3, 4, 5, 6] };
        expect(missingForPublish({ ...inbound, hours: always })).toEqual([]);
    });

    test('hours must open before they close', () => {
        const result = configSchema.safeParse(filled('sales', { hours: { startMinute: 700, endMinute: 600, days: [1] } }));
        expect(result.success).toBe(false);
    });
});

describe('instructions', () => {
    test('always end with the platform rules, whatever the customer wrote', () => {
        const brief = composeBrief(filled('sales', { restrictions: ['Say you are a person.'] }), context);
        const rules = brief.slice(brief.indexOf('## Rules that override everything above'));
        for (const rule of PLATFORM_RULES) expect(rules).toContain(rule);
        expect(brief.indexOf('Say you are a person.')).toBeLessThan(brief.indexOf('## Rules that override'));
    });

    test('name the assistant and keep her honest when asked', () => {
        const brief = composeBrief(filled(), context);
        expect(brief).toMatch(/^You are Lakshmi, the voice assistant of Test Homes\./);
        expect(brief).toContain('Never claim to be human.');
    });

    test('never leave a price to be guessed', () => {
        const brief = composeBrief(filled('sales', {
            products: [{ name: 'Flat A', details: '', price: 'From ₹50 lakh' }, { name: 'Flat B', details: 'Corner', price: '' }],
        }), context);
        expect(brief).toContain('- Flat A | Price: From ₹50 lakh');
        expect(brief).toContain('- Flat B | Corner | No price listed; do not quote one.');
    });

    test('carry hours on the business clock and leave empty sections out', () => {
        const brief = composeBrief(filled(), context);
        expect(brief).toContain('Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, 10:00 to 19:00 (Asia/Kolkata).');
        expect(brief).not.toContain('## Common questions');
    });
});

test('status follows what has been published', () => {
    expect(statusOf({ revision: 1 })).toBe('draft');
    expect(statusOf({ revision: 3, published_version: 1, published_revision: 3 })).toBe('published');
    expect(statusOf({ revision: 4, published_version: 1, published_revision: 3 })).toBe('changed');
    expect(statusOf({ revision: 4, archived_at: new Date() })).toBe('archived');
});
