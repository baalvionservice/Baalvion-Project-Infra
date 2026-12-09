'use strict';
const reschedules = require('../service/reschedules');
const campaigns = require('../service/campaigns');

const EVERY_MS = 5_000;

/** Rings the people a business has asked to have rung. One round at a time. */
function startDialler({ everyMs = EVERY_MS, log = console } = {}) {
    let busy = false;
    const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        try {
            await reschedules.tick(new Date(), log);
            await campaigns.tick(new Date(), log);
        } catch (err) {
            log.error('[ai-sales] dialler round failed', { name: err.name, code: err.code });
        } finally {
            busy = false;
        }
    }, everyMs);
    timer.unref();
    return { close: () => clearInterval(timer) };
}

module.exports = { startDialler };
