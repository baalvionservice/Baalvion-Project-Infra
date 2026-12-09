'use strict';
// The things an assistant may ask this service to do during a call.
const { z } = require('zod');
const property = require('./property');
const medical = require('./medical');

const day = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
    .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
const time = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/);
const name = z.string().trim().min(2).max(120);
const doctor = z.string().trim().max(80).optional();
const reference = z.string().trim().regex(/^[0-9a-f-]{36}$/i);

const text = (description) => ({ type: 'string', description });
const flag = (description) => ({ type: 'boolean', description });
const DAY = text('The day as YYYY-MM-DD.');
const TIME = text('The time as HH:MM on the 24-hour clock.');
const MAY_CALL = flag('True only if you asked and the person agreed to be called if this appointment has to change. False if they said no. Leave out if you did not ask.');

const amount = z.union([z.string(), z.number()]).transform((v) => property.amount(String(v))).refine((v) => v !== null, 'Write the full amount as a number');
const wanted = z.string().trim().max(20).transform((v) => property.spokenConfiguration(v)).refine((v) => v !== null, 'Not a kind of home');
const KIND = text(`One of: ${Object.keys(property.CONFIGURATIONS).join(', ')}.`);
const AMOUNT = text('The full amount in numbers, for example 4500000 for forty-five lakh.');

const TOOLS = {
    search_knowledge: {
        description: 'Look up what the business has written about a question.',
        input: z.object({ question: z.string().trim().min(2).max(300) }),
        properties: { question: text('The caller’s question, in the words they used.') },
        required: ['question'],
    },
    check_free_times: {
        description: 'List free appointment times. Without a date, gives the next free times.',
        input: z.object({ date: day.optional(), doctor }),
        properties: { date: DAY, doctor: text('The doctor or calendar the caller asked for.') },
        required: [],
    },
    book_appointment: {
        description: 'Book one appointment. Use only after the caller has agreed to the day and time.',
        input: z.object({
            date: day, time, name, doctor, reason: z.string().trim().max(500).optional(),
            phone: z.string().trim().max(30).optional(), may_call_if_changed: z.boolean().optional(),
        }),
        properties: {
            date: DAY, time: TIME, name: text('Name of the person coming.'), doctor: text('The doctor or calendar.'),
            reason: text('What the visit is for, in the caller’s words.'),
            phone: text('Only needed when the caller’s number is not known.'), may_call_if_changed: MAY_CALL,
        },
        required: ['date', 'time', 'name'],
    },
    find_my_appointments: {
        description: 'List the coming appointments booked under the number on this call. A medical business needs the patient’s name.',
        input: z.object({ patient_name: z.string().trim().max(120).optional() }),
        properties: { patient_name: text('The patient’s name, as the caller said it. Ask; never suggest one.') },
        required: [],
    },
    move_appointment: {
        description: 'Move one of the caller’s appointments to another free time.',
        input: z.object({ appointment_id: reference, date: day, time, may_call_if_changed: z.boolean().optional() }),
        properties: { appointment_id: text('The reference given by find_my_appointments.'), date: DAY, time: TIME, may_call_if_changed: MAY_CALL },
        required: ['appointment_id', 'date', 'time'],
    },
    cancel_appointment: {
        description: 'Cancel one of the caller’s appointments, after they have confirmed it.',
        input: z.object({ appointment_id: reference }),
        properties: { appointment_id: text('The reference given by find_my_appointments.') },
        required: ['appointment_id'],
    },
    take_message: {
        description: 'Save a message for the staff, including a request to be called back.',
        input: z.object({ message: z.string().trim().min(2).max(1000), name: z.string().trim().max(120).optional(), urgent: z.boolean().optional() }),
        properties: {
            message: text('What the staff need to know.'), name: text('The caller’s name.'),
            urgent: flag('True for pain, an emergency, a complaint or anything that cannot wait.'),
        },
        required: ['message'],
    },
    find_homes: {
        only: 'real_estate',
        description: 'List homes that are free and may be quoted, with their prices.',
        input: z.object({ configuration: wanted.optional(), max_budget: amount.optional(), area: z.string().trim().max(200).optional() }),
        properties: { configuration: KIND, max_budget: AMOUNT, area: text('The area or city the caller prefers.') },
        required: [],
    },
    save_buyer_needs: {
        only: 'real_estate',
        description: 'Write down what the caller is looking for. Send only what they actually said.',
        input: z.object({
            name: z.string().trim().min(2).max(120).optional(), configuration: wanted.optional(),
            min_budget: amount.optional(), max_budget: amount.optional(), area: z.string().trim().max(200).optional(),
            timeline: z.enum(property.TIMELINES).optional(), financing: z.enum(property.FINANCING).optional(),
            purpose: z.enum(property.PURPOSES).optional(), best_time_to_call: z.string().trim().max(200).optional(),
            may_call_back: z.boolean().optional(), next_step: z.string().trim().max(300).optional(), next_step_date: day.optional(),
        }),
        properties: {
            name: text('The caller’s name.'), configuration: KIND, min_budget: AMOUNT, max_budget: AMOUNT,
            area: text('Preferred areas, separated by commas.'),
            timeline: text('When they want to buy: now, 3_months, 6_months, 12_months or later.'),
            financing: text('own_funds, loan_approved, loan_needed or not_sure.'),
            purpose: text('own_use or investment.'), best_time_to_call: text('When they asked to be called.'),
            may_call_back: flag('True only if you asked whether you may call again and they said yes.'),
            next_step: text('What was agreed to happen next.'), next_step_date: DAY,
        },
        required: [],
    },
    hand_to_sales: {
        only: 'real_estate',
        description: 'Pass this buyer to a salesperson, with the reason. Use when they ask for a person, want to negotiate, are ready to book, or you cannot help.',
        input: z.object({ reason: z.string().trim().min(2).max(500), name: z.string().trim().max(120).optional() }),
        properties: { reason: text('Why a person is needed and what the buyer wants.'), name: text('The caller’s name.') },
        required: ['reason'],
    },
    set_outcome: {
        description: 'Record how this call ended, once, before it finishes. For call_back give the day and time the person asked to be rung.',
        input: z.object({
            outcome: z.enum(['interested', 'not_interested', 'call_back', 'wrong_person']),
            callback_date: day.optional(), callback_time: time.optional(), note: z.string().trim().max(300).optional(),
        }),
        properties: {
            outcome: text('interested if they want to go ahead or visit; not_interested if they said no; call_back if they asked to be rung at another time; wrong_person if this is not the person or the number is wrong.'),
            callback_date: DAY, callback_time: TIME, note: text('One short line about what they said.'),
        },
        required: ['outcome'],
    },
    stop_calling: {
        description: 'Put the number on this call on the do-not-contact list. Use as soon as the person asks not to be called.',
        input: z.object({}),
        properties: {},
        required: [],
    },
};

/** The definitions to enter in the voice provider's agent, as client tools that wait for a response. */
const definitions = () => Object.entries(TOOLS).map(([tool, t]) => ({
    type: 'client', name: tool, description: t.description, expects_response: true,
    parameters: { type: 'object', properties: t.properties, required: t.required },
}));

const SHARED = [
    '- Say something is booked, moved, cancelled or noted only after the tool says so. If a tool fails or is missing, say it has not been done.',
    '- Offer only times that check_free_times returned. Repeat the day, date and time before booking.',
    '- When book_appointment succeeds, the appointment is confirmed; this replaces any wording above about it being only a request.',
    '- Before booking, ask whether they may be called if the time has to change.',
    '- Before the call ends, use set_outcome once: interested, not_interested, call_back (ask for the day and time) or wrong_person. If they ask not to be called again, use stop_calling as well.',
    '- You cannot transfer this call. If someone must speak to a person, use take_message and say that someone will call back. In an emergency, tell them to ring the local emergency number or go to the nearest hospital now, then take an urgent message.',
];

const SECTOR = {
    real_estate: [
        '- Quote a home, a price or availability only from find_homes or the project information. Never discount, negotiate or estimate.',
        '- If the buyer is interested, ask which day suits them for a site visit and book it. If they cannot say, ask when to ring again.',
        '- Save what the buyer tells you with save_buyer_needs as you learn it. A site visit is book_appointment.',
        '- Use hand_to_sales for price discussions, questions outside what is written, a buyer ready to book, an annoyed caller, or an answer you have had to ask for twice. Say a salesperson will contact them; do not promise when.',
    ],
};

const offeredTo = (industry) => Object.entries(TOOLS).filter(([, t]) => !t.only || t.only === industry);

/** What a call is told about the tools, which differ with the kind of business. */
const briefFor = (industry, callingCode) => {
    const workspace = { industry, defaultCallingCode: callingCode };
    const names = offeredTo(industry).map(([name]) => name);
    return [
        '## What you can do on this call',
        `You have these tools: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`,
        ...SHARED,
        ...(medical.isMedical(workspace) ? medical.rulesFor(workspace) : []),
        ...(SECTOR[industry] ?? []),
    ].join('\n');
};

module.exports = { TOOLS, definitions, briefFor };
