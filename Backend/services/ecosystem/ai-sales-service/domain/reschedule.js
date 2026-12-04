'use strict';
const USE_CASES = ['service', 'transactional'];
// These pass with time or with a register check, so the request waits instead of ending.
const WAITABLE = ['quiet_hours', 'preference_check_missing', 'compliance_not_approved'];

const REASONS = {
    no_consent: 'No agreement to be called is recorded.',
    opted_out: 'They asked not to be called.',
    on_do_not_contact_list: 'Their number is on a do-not-contact list.',
    on_preference_register: 'Their number is blocked on the do-not-disturb register.',
    preference_check_missing: 'The do-not-disturb register has not been checked for their number.',
    compliance_not_approved: 'Phone calls are not approved for this account.',
    quiet_hours: 'It is outside calling hours.',
    time_zone_unknown: 'Their time zone is not known.',
    demo_workspace: 'A demo account never rings anyone.',
    assistant_may_not_book: 'The assistant is not allowed to book into this calendar.',
    not_a_test_number: 'Before release, only listed test numbers can be rung.',
};

const describe = (blockers) => blockers.map((b) => REASONS[b] ?? b).join(' ');

/**
 * Whether someone may be rung about this appointment. What they said when booking counts,
 * but a later "stop calling" always wins, and a "no" at booking is respected.
 */
function agreement(mayCall, leadStatus) {
    if (leadStatus === 'withdrawn') return 'withdrawn';
    if (mayCall === true) return 'granted';
    if (mayCall === false) return 'unknown';
    return leadStatus;
}

const GREETINGS = {
    en: (assistant, business, person) => `Hello, this is ${assistant}, calling from ${business}. May I speak with ${person}?`,
    hi: (assistant, business, person) => `नमस्ते, मैं ${business} से ${assistant} बोल रही हूँ। क्या मैं ${person} से बात कर सकती हूँ?`,
    mr: (assistant, business, person) => `नमस्कार, मी ${business} मधून ${assistant} बोलत आहे. मी ${person} यांच्याशी बोलू शकते का?`,
    hinglish: (assistant, business, person) => `Hello, main ${business} se ${assistant} bol rahi hoon. Kya main ${person} se baat kar sakti hoon?`,
};

const greeting = (language, assistant, business, person) => (GREETINGS[language] ?? GREETINGS.en)(assistant, business, person);

/** The reason the business gave for closing the day stays inside the business. */
const brief = ({ person, calendar, when, reference }) => [
    '## Why you are ringing',
    `${person} had an appointment with ${calendar} on ${when}. The business cannot keep that time.`,
    `Appointment reference for your tools: ${reference}.`,
    `- First make sure you are speaking with ${person}. If it is someone else, say only who you are and which business you are calling from, ask when ${person} can be reached, and say nothing about the appointment.`,
    '- Apologise, say the time has to change, and do not guess why.',
    '- Use check_free_times, agree a new time, then move_appointment. If they would rather cancel, use cancel_appointment.',
    '- If they cannot decide now, use take_message so that the staff can ring.',
].join('\n');

module.exports = { USE_CASES, WAITABLE, describe, agreement, greeting, brief };
