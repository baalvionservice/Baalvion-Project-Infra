'use strict';
// Sellers do not need KYC until the owner sets CHANNEL_KYC_REQUIRED_FROM (YYYY-MM-DD). Set it at
// least 60 days ahead: sellers see the date in their panel, and from that day KYC is required.
function requiredFrom() {
    const date = new Date(process.env.CHANNEL_KYC_REQUIRED_FROM || '');
    return Number.isNaN(date.getTime()) ? null : date;
}

function required(now = new Date()) {
    const from = requiredFrom();
    return !!from && now >= from;
}

module.exports = { requiredFrom, required };
