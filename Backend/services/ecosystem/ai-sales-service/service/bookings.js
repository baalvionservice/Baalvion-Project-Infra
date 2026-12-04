'use strict';
const { transaction } = require('../db');
const { COUNTRIES } = require('../domain/market');
const { normalizePhone } = require('../domain/phone');
const { AppError, badRequest, conflict, notFound } = require('../utils/errors');
const salesLog = require('./salesLog');

// A public form can be filled by a program. This is far above real demand for now.
const PER_DAY = 200;

const COLUMNS = `id, business_name AS "businessName", person_name AS "personName", industry, country,
    phone_e164 AS phone, email, note, status, created_at AS "bookedAt",
    CASE WHEN advance_amount IS NULL THEN NULL ELSE json_build_object(
      'amount', advance_amount::text, 'currency', advance_currency, 'reference', advance_reference,
      'receivedOn', advance_on) END AS advance`;

/** The answer is the same for a new request and a repeated one, so it reveals nothing about others. */
async function take(fields) {
    const country = COUNTRIES[fields.country];
    const phone = normalizePhone(fields.phone, country.callingCode);
    if (!phone.ok) {
        throw badRequest('Check the phone number. Outside India, start it with + and the country code.', [{ field: 'phone', message: 'Not a usable number' }]);
    }
    await transaction({}, async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['ai-sales:bookings']);
        const { rows: [seen] } = await client.query(
            `SELECT count(*)::int AS today, count(*) FILTER (WHERE phone_e164 = $1)::int AS theirs
             FROM bookings WHERE created_at > now() - interval '1 day'`,
            [phone.e164],
        );
        if (seen.theirs) return;
        if (seen.today >= PER_DAY) throw new AppError('BUSY', 'We cannot take more requests today. Please try again tomorrow.', 429);
        await client.query(
            `INSERT INTO bookings (business_name, person_name, industry, country, phone_e164, email, note, agreed_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
            [fields.businessName, fields.personName, fields.industry, fields.country, phone.e164, fields.email || null, fields.note ?? ''],
        );
    });
    return { received: true };
}

const list = () => transaction({}, async (client) => (await client.query(
    `SELECT ${COLUMNS} FROM bookings ORDER BY (status = 'closed'), created_at DESC LIMIT 500`,
)).rows);

const setStatus = (actorId, id, status) => transaction({}, async (client) => {
    const { rows } = await client.query(
        `UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`, [id, status],
    );
    if (!rows[0]) throw notFound('Booking');
    await salesLog.record(client, actorId, 'booking.status', id, { status });
    return rows[0];
});

const recordAdvance = (actorId, id, { amount, currency, reference, receivedOn }) => transaction({}, async (client) => {
    const { rows: [before] } = await client.query('SELECT advance_amount FROM bookings WHERE id = $1 FOR UPDATE', [id]);
    if (!before) throw notFound('Booking');
    if (before.advance_amount !== null) throw conflict('An advance is already written down for this booking.');
    const { rows } = await client.query(
        `UPDATE bookings SET advance_amount = $2, advance_currency = $3, advance_reference = $4, advance_on = $5,
             advance_by = $6, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, amount, currency, reference, receivedOn, actorId],
    );
    await salesLog.record(client, actorId, 'booking.advance', id, { amount, currency, reference, receivedOn });
    return rows[0];
});

module.exports = { take, list, setStatus, recordAdvance };
