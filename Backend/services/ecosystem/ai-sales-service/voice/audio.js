'use strict';
// Exotel plays audio only in blocks: multiples of 320 bytes, and at least 3,200 (a tenth of a
// second of 16-bit sound at 8 kHz).

const BLOCK = 3200;
const MAX = 96_000;

function createBlocker(send) {
    let held = Buffer.alloc(0);
    const drain = () => {
        while (held.length >= BLOCK) {
            const size = Math.min(MAX, held.length - (held.length % BLOCK));
            send(held.subarray(0, size));
            held = held.subarray(size);
        }
    };
    return {
        push(chunk) {
            held = held.length ? Buffer.concat([held, chunk]) : chunk;
            drain();
        },
        /** Sends what is left, padded with silence to a whole block. */
        flush() {
            if (!held.length) return;
            const block = Buffer.alloc(BLOCK);
            held.copy(block);
            held = Buffer.alloc(0);
            send(block);
        },
        clear() {
            held = Buffer.alloc(0);
        },
    };
}

module.exports = { createBlocker, BLOCK };
