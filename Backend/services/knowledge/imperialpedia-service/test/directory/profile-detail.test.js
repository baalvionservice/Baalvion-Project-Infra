'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const hours = require('../../service/directory/hoursService');
const images = require('../../service/directory/imageService');
const attributes = require('../../service/directory/attributeService');

// --- hours ---------------------------------------------------------------------------------
// The rule under test is a product rule, not a formatting one: the directory must never
// assert that a real business is closed when it simply has no data. A visitor acts on that.

test('a business with no hours is UNKNOWN, never closed', () => {
    const payload = hours.buildHoursPayload([]);
    assert.equal(payload.hasHours, false);
    assert.ok(payload.week.every((d) => d.state === 'unknown'));
    // The distinction that matters: not one day is reported as closed.
    assert.ok(!payload.week.some((d) => d.state === 'closed'));
});

test('an explicit closed day is distinguishable from an unknown one', () => {
    const payload = hours.buildHoursPayload([{ day_of_week: 7, is_closed: true }]);
    assert.equal(payload.week[6].state, 'closed', 'Sunday was explicitly stated closed');
    assert.equal(payload.week[0].state, 'unknown', 'Monday was never stated');
    assert.equal(payload.hasHours, true);
    assert.equal(payload.isComplete, false, 'partial data must not present as a full week');
});

test('a day can hold several intervals', () => {
    const payload = hours.buildHoursPayload([
        { day_of_week: 1, opens_at: '13:00:00', closes_at: '17:00:00' },
        { day_of_week: 1, opens_at: '09:00:00', closes_at: '12:00:00' },
    ]);
    assert.equal(payload.week[0].state, 'open');
    // Sorted regardless of insertion order.
    assert.deepEqual(payload.week[0].intervals.map((i) => i.opens), ['09:00', '13:00']);
});

test('an overnight span is flagged rather than rendered backwards', () => {
    const payload = hours.buildHoursPayload([{ day_of_week: 5, opens_at: '22:00:00', closes_at: '02:00:00' }]);
    assert.equal(payload.week[4].intervals[0].overnight, true);
});

test('24-hour days are their own state', () => {
    const payload = hours.buildHoursPayload([{ day_of_week: 3, is_24h: true }]);
    assert.equal(payload.week[2].state, 'open_24h');
});

test('dated special hours never contaminate the weekly pattern', () => {
    // One bank-holiday closure must not make every Monday read as closed.
    const payload = hours.buildHoursPayload([
        { day_of_week: 1, opens_at: '09:00:00', closes_at: '17:00:00' },
        { day_of_week: 1, is_closed: true, valid_from: '2030-12-25', valid_to: '2030-12-25', label: 'Christmas Day' },
    ]);
    assert.equal(payload.week[0].state, 'open');
    assert.equal(payload.special.length, 1);
    assert.equal(payload.special[0].label, 'Christmas Day');
});

test('past special hours are dropped', () => {
    const payload = hours.buildHoursPayload([
        { day_of_week: 1, is_closed: true, valid_from: '2020-01-01', valid_to: '2020-01-02', label: 'Old closure' },
    ]);
    assert.equal(payload.special.length, 0, 'an expired closure is not current information');
});

test('structured data is emitted only for days we actually know', () => {
    const spec = hours.toSchemaOrg([
        { day_of_week: 1, opens_at: '09:00:00', closes_at: '17:00:00' },
        { day_of_week: 2, is_closed: true },
    ]);
    // Monday only. The closed Tuesday produces no entry (absence already means closed), and
    // the five unknown days produce nothing — inventing them would be fabricated markup.
    assert.equal(spec.length, 1);
    assert.match(spec[0].dayOfWeek, /Monday$/);
    assert.equal(hours.toSchemaOrg([]).length, 0);
});

// --- images ----------------------------------------------------------------------------------

test('only https URLs on allow-listed hosts are accepted', () => {
    assert.ok(images.validateUrl('https://api.baalvion.com/uploads/a.jpg'));
    // http on an https page is mixed content and gets blocked by the browser.
    assert.throws(() => images.validateUrl('http://api.baalvion.com/a.jpg'), /INSECURE|https/i);
    assert.throws(() => images.validateUrl('https://evil.example/a.jpg'), /not allow-listed/);
});

test('a look-alike host cannot pass as a subdomain', () => {
    // endsWith('imperialpedia.com') would wrongly accept this; label comparison does not.
    assert.throws(() => images.validateUrl('https://evil-imperialpedia.com/a.jpg'), /not allow-listed/);
    assert.ok(images.validateUrl('https://cdn.imperialpedia.com/a.jpg'), 'a real subdomain is fine');
});

test('script-bearing and credential-bearing URLs are rejected', () => {
    assert.throws(() => images.validateUrl('javascript:alert(1)'));
    assert.throws(() => images.validateUrl('data:image/png;base64,AAAA'));
    assert.throws(() => images.validateUrl('https://user:pass@api.baalvion.com/a.jpg'), /credentials/);
});

test('SVG is refused as a business image', () => {
    // An SVG is an executable document, not a photograph.
    assert.throws(() => images.validateMimeType('image/svg+xml'), /Unsupported/);
    assert.equal(images.validateMimeType('IMAGE/JPEG'), 'image/jpeg');
    assert.equal(images.validateMimeType('image/webp; charset=utf-8'), 'image/webp');
});

test('gallery order is primary-first and stable', () => {
    const ordered = images.orderForDisplay([
        { id: 'c', position: 2, status: 'active' },
        { id: 'a', position: 0, status: 'active', is_primary: true },
        { id: 'b', position: 1, status: 'active' },
        { id: 'x', position: 0, status: 'pending' },
    ]);
    assert.deepEqual(ordered.map((i) => i.id), ['a', 'b', 'c']);
    // A pending image must never reach a public gallery.
    assert.ok(!ordered.some((i) => i.id === 'x'));
});

test('an owner may curate their own uploads but not provider media', () => {
    const providerImage = { source_layer: 'provider' };
    const ownerImage = { source_layer: 'owner' };
    assert.equal(images.canMutate(providerImage, { isOwner: true }), false,
        'a licence to display is not a licence to hand editorial control to a third party');
    assert.equal(images.canMutate(ownerImage, { isOwner: true }), true);
    assert.equal(images.canMutate(providerImage, { isAdmin: true }), true);
    assert.equal(images.canMutate(ownerImage, {}), false, 'a stranger may mutate nothing');
});

// --- attributes --------------------------------------------------------------------------------

test('values are coerced into the column their definition declares', () => {
    assert.deepEqual(attributes.toColumns({ key: 'delivery', data_type: 'boolean' }, 'yes'),
        { value_boolean: true, value_text: null, value_number: null });
    assert.deepEqual(attributes.toColumns({ key: 'seats', data_type: 'number' }, '42'),
        { value_boolean: null, value_text: null, value_number: 42 });
    assert.deepEqual(attributes.toColumns({ key: 'parking', data_type: 'text' }, 'Street'),
        { value_boolean: null, value_text: 'Street', value_number: null });
});

test('a value that does not fit its type is rejected, never guessed', () => {
    // "maybe" silently becoming true is how an accessibility flag ends up asserting
    // something the business never said.
    assert.throws(() => attributes.toColumns({ key: 'delivery', data_type: 'boolean' }, 'maybe'), /boolean/);
    assert.throws(() => attributes.toColumns({ key: 'seats', data_type: 'number' }, 'lots'), /number/);
});

test('enum values are constrained to the definition', () => {
    const def = { key: 'price_band', data_type: 'enum', allowed_values: ['low', 'medium', 'high'] };
    assert.equal(attributes.toColumns(def, 'low').value_text, 'low');
    assert.throws(() => attributes.toColumns(def, 'free'), /must be one of/);
});

test('a false attribute is a real value and is displayed', () => {
    const rows = [
        { value_boolean: false, definition: { key: 'wheelchair_accessible', label: 'Wheelchair accessible', data_type: 'boolean', group_name: 'Accessibility', is_active: true } },
        { value_boolean: null, definition: { key: 'parking', label: 'Parking', data_type: 'boolean', is_active: true } },
    ];
    const shown = attributes.forDisplay(rows);
    // "No wheelchair access" is information a visitor needs; dropping it would be
    // indistinguishable from "we do not know".
    assert.equal(shown.length, 1);
    assert.equal(shown[0].value, false);
    assert.equal(shown[0].key, 'wheelchair_accessible');
});

test('inactive definitions disappear from display', () => {
    const shown = attributes.forDisplay([
        { value_boolean: true, definition: { key: 'retired', label: 'Retired', data_type: 'boolean', is_active: false } },
    ]);
    assert.deepEqual(shown, []);
});

test('attributes group for a sectioned UI', () => {
    const groups = attributes.grouped([
        { key: 'a', label: 'A', group: 'Accessibility', value: true },
        { key: 'b', label: 'B', group: null, value: true },
    ]);
    assert.deepEqual(groups.map((g) => g.name).sort(), ['Accessibility', 'Other']);
});
