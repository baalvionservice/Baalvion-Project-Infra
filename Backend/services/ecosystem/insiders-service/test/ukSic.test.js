'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NAMES = require('../data/ukSic');

// Every sector the UK import searches must have a name, or those companies stay unfilterable.
const IMPORTED = ['62012', '62020', '62090', '62011', '63110', '63120', '63990', '72110', '72190',
    '58210', '58290', '71129', '74909', '26200', '26110', '86900', '21100', '21200'];

test('every imported UK sector code has its official name', () => {
    for (const code of IMPORTED) assert.ok(NAMES[code] && NAMES[code].length > 5, code);
    assert.equal(NAMES['62012'], 'Business and domestic software development');
    assert.equal(NAMES['86900'], 'Other human health activities');
});

test('codes are 5 digits and names are plain text', () => {
    for (const [code, name] of Object.entries(NAMES)) {
        assert.match(code, /^\d{5}$/);
        assert.equal(typeof name, 'string');
        assert.ok(!/[<>]/.test(name), code);
    }
});
