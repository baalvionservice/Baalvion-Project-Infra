'use strict';
const { CONFIGURATIONS } = require('./property');

const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Lakhs and crores for rupees, plain thousands for everything else. */
function price(currency, amount) {
    if (amount === null || amount === undefined) return null;
    const [whole, fraction = ''] = String(amount).split('.');
    const grouped = ['INR', 'NPR'].includes(currency)
        ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')}${whole.length > 3 ? ',' : ''}${whole.slice(-3)}`
        : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${currency} ${grouped}${/[1-9]/.test(fraction) ? `.${fraction}` : ''}`;
}

function lineOf(home) {
    return [
        `${home.projectName}${home.locality ? `, ${home.locality}` : ''}`,
        `${CONFIGURATIONS[home.configuration]} ${home.code}`,
        home.areaSqft ? `${Number(home.areaSqft)} sq ft` : null,
        price(home.currency, home.price) ?? 'Price on request',
    ].filter(Boolean).join(' · ');
}

/**
 * The email a buyer gets after talking to a business. Only what the business approved is in it,
 * and it says how to stop. Nothing is promised: no returns, no possession dates, no discounts.
 */
function homesEmail({ business, name, homes }) {
    const lines = homes.map(lineOf);
    const hello = name ? `Hello ${name},` : 'Hello,';
    const stop = `If you would rather not hear from ${business} by email, reply to this message with the word STOP.`;
    const intro = `Thank you for speaking with ${business}. These are the homes that suit what you told us:`;
    const close = 'Prices and availability can change. A salesperson will confirm the details with you before anything is booked.';
    return {
        subject: `Homes that suit you – ${business}`,
        text: [hello, '', intro, '', ...lines.map((l) => `- ${l}`), '', close, '', stop].join('\n'),
        html: `<p>${escape(hello)}</p><p>${escape(intro)}</p><ul>${lines.map((l) => `<li>${escape(l)}</li>`).join('')}</ul>`
            + `<p>${escape(close)}</p><p style="color:#666;font-size:13px">${escape(stop)}</p>`,
    };
}

module.exports = { homesEmail, price };
