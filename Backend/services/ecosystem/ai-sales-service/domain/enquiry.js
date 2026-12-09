'use strict';
// Reads what a website form, an automation tool or a Google lead form sends into one shape.

const NAMES = {
    name: ['name', 'full_name', 'fullname', 'full name', 'your name'],
    first: ['first_name', 'firstname', 'first name'],
    last: ['last_name', 'lastname', 'last name'],
    phone: ['phone', 'phone_number', 'phonenumber', 'mobile', 'mobile_number', 'contact_number', 'tel'],
    email: ['email', 'email_address', 'work_email', 'e-mail'],
    message: ['message', 'notes', 'note', 'comments', 'query', 'requirement'],
    reference: ['id', 'external_id', 'lead_id', 'leadgen_id'],
    consent: ['consent', 'agree', 'agreed'],
};

const textOf = (value) => (['string', 'number', 'boolean'].includes(typeof value) ? String(value).replace(/\u0000/g, '').trim() : '');

/** Google lead forms send a list of answers; everything else sends plain fields. */
function flatten(body) {
    if (!Array.isArray(body.user_column_data)) return body;
    const answers = body.user_column_data.slice(0, 50)
        .map((c) => [textOf(c?.column_id).toLowerCase(), textOf(c?.string_value)]);
    return { ...Object.fromEntries(answers), lead_id: body.lead_id, is_test: body.is_test };
}

function readEnquiry(body) {
    const fields = Object.fromEntries(Object.entries(flatten(body ?? {})).map(([k, v]) => [k.trim().toLowerCase(), v]));
    const first = (kind) => NAMES[kind].map((k) => textOf(fields[k])).find(Boolean) ?? '';
    const name = first('name') || [first('first'), first('last')].filter(Boolean).join(' ');
    return {
        name: name.slice(0, 160),
        phone: first('phone').slice(0, 40),
        email: first('email').slice(0, 254),
        message: first('message').slice(0, 1000),
        reference: first('reference').slice(0, 200) || null,
        // Only a clear yes counts. A missing box is not an agreement.
        agreed: ['yes', 'true', 'on', '1'].includes(first('consent').toLowerCase()),
        test: textOf(fields.is_test).toLowerCase() === 'true',
    };
}

module.exports = { readEnquiry };
