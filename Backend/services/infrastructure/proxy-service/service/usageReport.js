'use strict';
/** Reading the gateway's usage reports. No dependencies, so it can be tested on its own. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const byteCount = (v) => {
    const n = Number(v || 0);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/** Turn a raw stream entry into a usage report, or null if it can never be charged. */
function parseEntry(id, fieldList) {
    const f = {};
    for (let i = 0; i + 1 < (fieldList || []).length; i += 2) f[fieldList[i]] = fieldList[i + 1];
    const bytesIn = byteCount(f.bytesIn);
    const bytesOut = byteCount(f.bytesOut);
    if (f.kind !== 'proxy.traffic' || !UUID.test(f.org || '') || bytesIn === null || bytesOut === null) return null;
    return {
        eventId: id,
        orgId: f.org,
        apiKeyId: UUID.test(f.apiKey || '') ? f.apiKey : null,
        provider: f.provider || null,
        bytesIn,
        bytesOut,
    };
}

module.exports = { parseEntry, UUID };
