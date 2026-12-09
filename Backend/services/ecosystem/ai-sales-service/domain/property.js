'use strict';
const { parseCsv, CsvError } = require('./csv');

const CONFIGURATIONS = {
    '1rk': '1 RK', '1bhk': '1 BHK', '2bhk': '2 BHK', '3bhk': '3 BHK', '4bhk': '4 BHK or larger',
    villa: 'Villa', plot: 'Plot', shop: 'Shop', office: 'Office',
};
const CURRENCIES = ['INR', 'USD', 'AED', 'SAR', 'QAR', 'NPR', 'SGD', 'GBP', 'CAD', 'AUD'];
const TIMELINES = ['now', '3_months', '6_months', '12_months', 'later'];
const FINANCING = ['own_funds', 'loan_approved', 'loan_needed', 'not_sure'];
const PURPOSES = ['own_use', 'investment'];

const DEAL_STEPS = ['held', 'booked', 'agreement', 'completed'];
const UNIT_STATUS_FOR_DEAL = { held: 'held', booked: 'booked', agreement: 'booked', completed: 'sold', cancelled: 'available' };
const CHECKLIST = ['identity_documents', 'booking_form', 'agreement_signed', 'registration', 'loan_disbursed', 'keys_handed_over'];
const REQUEST_KINDS = ['handover', 'document', 'payment', 'defect', 'question'];

const STAGE_POINTS = {
    connected: [10, 'Has spoken with you'],
    qualified: [20, 'Marked as a serious buyer'],
    follow_up: [12, 'Waiting for a follow-up'],
    visit_booked: [30, 'A site visit is booked'],
    visit_completed: [35, 'Has visited the site'],
};
const TIMELINE_POINTS = { now: [25, 'Wants to buy now'], '3_months': [18, 'Plans to buy within 3 months'], '6_months': [8, 'Plans to buy within 6 months'] };
const FINANCING_POINTS = { own_funds: [15, 'Has own funds'], loan_approved: [15, 'Home loan approved'], loan_needed: [6, 'Needs a home loan'] };

/**
 * How soon a buyer deserves attention. Plain points for facts on record, each given with
 * its reason, so that staff can see why one name is above another.
 */
function score({ stage, profile, matches, fresh = false }) {
    const parts = [
        // Someone who has just asked, and whom nobody has reached yet, should not wait.
        fresh && ['eligible', 'queued', 'contacting'].includes(stage) ? [60, 'Enquired in the last 3 days and not spoken to yet'] : null,
        STAGE_POINTS[stage],
        TIMELINE_POINTS[profile?.timeline],
        FINANCING_POINTS[profile?.financing],
        profile?.configurations?.length ? [5, 'Said what kind of home they need'] : null,
        profile?.budgetMax && matches > 0 ? [20, 'A home you have fits the budget'] : null,
    ].filter(Boolean);
    const points = Math.min(100, parts.reduce((sum, [p]) => sum + p, 0));
    const band = points >= 60 ? 'hot' : points >= 35 ? 'warm' : 'early';
    return { points, band, reasons: parts.map(([, why]) => why) };
}

const spokenConfiguration = (text) => {
    const plain = String(text ?? '').toLowerCase().replace(/[\s.-]+/g, '');
    if (Object.hasOwn(CONFIGURATIONS, plain)) return plain;
    const rooms = plain.match(/^([1-9])(bhk|bedrooms?|bed)$/);
    if (rooms) return Number(rooms[1]) >= 4 ? '4bhk' : `${rooms[1]}bhk`;
    return { flat: null, bungalow: 'villa', land: 'plot', showroom: 'shop' }[plain] ?? null;
};

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const amount = (text) => {
    const plain = String(text ?? '').replace(/[,\s]/g, '');
    return AMOUNT.test(plain) && Number(plain) > 0 ? plain : null;
};

const COLUMNS = {
    code: ['unit', 'unit number', 'unit no', 'flat', 'flat no', 'code'],
    configuration: ['type', 'configuration', 'bhk'],
    area: ['area', 'carpet area', 'carpet area sqft', 'area sqft'],
    price: ['price', 'amount', 'cost'],
    floor: ['floor', 'tower', 'wing'],
    note: ['note', 'notes', 'remarks'],
};
const UNIT_ROWS = 1000;

/** A price list saved as CSV. A row that cannot be read exactly is reported, never guessed. */
function readUnits(text) {
    const { headers, rows } = parseCsv(text);
    const lower = headers.map((h) => h.trim().toLowerCase());
    const at = Object.fromEntries(Object.entries(COLUMNS).map(([field, names]) => [field, lower.findIndex((h) => names.includes(h))]));
    if (at.code === -1 || at.configuration === -1) throw new CsvError('The file needs a "unit" column and a "type" column.');
    if (rows.length > UNIT_ROWS) throw new CsvError(`One file can hold ${UNIT_ROWS} homes at most.`);
    const units = [];
    const problems = [];
    const seen = new Set();
    rows.forEach((row, index) => {
        const cell = (field) => (at[field] === -1 ? '' : String(row[at[field]] ?? '').trim());
        const wrong = [];
        const code = cell('code');
        const configuration = spokenConfiguration(cell('configuration'));
        const area = cell('area') ? amount(cell('area')) : null;
        const price = cell('price') ? amount(cell('price')) : null;
        if (!code || code.length > 60) wrong.push('unit number');
        else if (seen.has(code.toLowerCase())) wrong.push('unit number repeats');
        if (!configuration) wrong.push('type');
        if (cell('area') && (!area || Number(area) >= 1e8)) wrong.push('area');
        if (cell('price') && !price) wrong.push('price (write the full number)');
        if (wrong.length) return problems.push({ row: index + 2, problem: `Check: ${wrong.join(', ')}` });
        seen.add(code.toLowerCase());
        return units.push({ row: index + 2, code, configuration, area, price, floor: cell('floor').slice(0, 40), note: cell('note').slice(0, 300) });
    });
    return { units, problems };
}

module.exports = {
    CONFIGURATIONS, CURRENCIES, TIMELINES, FINANCING, PURPOSES, DEAL_STEPS, UNIT_STATUS_FOR_DEAL,
    CHECKLIST, REQUEST_KINDS, score, spokenConfiguration, amount, readUnits,
};
