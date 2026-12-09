'use strict';

const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Deliberately carries nothing about the caller. Email is read on lock screens and shared
 * computers, and for a clinic the message itself is patient information.
 */
function urgentEmail({ business, count, link }) {
    const name = business.replace(/\s+/g, ' ').trim();
    const waiting = count === 1 ? 'An urgent message is waiting' : `${count} urgent messages are waiting`;
    const about = 'The caller’s details are not included in this email. Marking a message done stops its reminder.';
    return {
        subject: `${waiting} – ${name}`,
        text: `${waiting} for ${name}.\n\nRead and answer: ${link}\n\n${about}`,
        html: `<p><strong>${escape(waiting)}</strong> for ${escape(name)}.</p>`
            + `<p><a href="${escape(link)}">Read and answer</a></p>`
            + `<p style="color:#666;font-size:13px">${escape(about)}</p>`,
    };
}

module.exports = { urgentEmail };
