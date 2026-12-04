'use strict';
// The things an assistant may ask this service to do during a call.
const { z } = require('zod');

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
        description: 'List the coming appointments booked under the number on this call.',
        input: z.object({}),
        properties: {},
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

const BRIEF = [
    '## What you can do on this call',
    'You have these tools: search_knowledge, check_free_times, book_appointment, find_my_appointments, move_appointment, cancel_appointment, take_message and stop_calling.',
    '- Say something is booked, moved, cancelled or noted only after the tool says so. If a tool fails or is missing, say it has not been done.',
    '- Offer only times that check_free_times returned. Repeat the day, date and time before booking.',
    '- When book_appointment succeeds, the appointment is confirmed; this replaces any wording above about it being only a request.',
    '- Before booking, ask whether they may be called if the time has to change.',
    '- You cannot transfer this call. If someone must speak to a person, use take_message and say that someone will call back. In an emergency, tell them to ring the local emergency number or go to the nearest hospital now, then take an urgent message.',
].join('\n');

module.exports = { TOOLS, definitions, BRIEF };
