'use strict';

/**
 * Where the team sells. Listing a country here lets a business be recorded and given an
 * account; it does not mean calls are allowed there, which compliance approval decides.
 */
const COUNTRIES = {
    IN: { label: 'India', callingCode: '91', timezone: 'Asia/Kolkata' },
    AE: { label: 'United Arab Emirates', callingCode: '971', timezone: 'Asia/Dubai' },
    SA: { label: 'Saudi Arabia', callingCode: '966', timezone: 'Asia/Riyadh' },
    QA: { label: 'Qatar', callingCode: '974', timezone: 'Asia/Qatar' },
    NP: { label: 'Nepal', callingCode: '977', timezone: 'Asia/Kathmandu' },
    SG: { label: 'Singapore', callingCode: '65', timezone: 'Asia/Singapore' },
    GB: { label: 'United Kingdom', callingCode: '44', timezone: 'Europe/London' },
    US: { label: 'United States', callingCode: '1', timezone: 'America/New_York' },
    CA: { label: 'Canada', callingCode: '1', timezone: 'America/Toronto' },
    AU: { label: 'Australia', callingCode: '61', timezone: 'Australia/Sydney' },
};

/**
 * The kind of business, and the agent its demo starts from. A locked kind is not offered to new
 * businesses yet; accounts already made keep working. Open one by setting `open: true`.
 */
const INDUSTRIES = {
    dental: { label: 'Dentist', template: 'clinic', open: true },
    healthcare: { label: 'Clinic or hospital', template: 'clinic', open: true },
    real_estate: { label: 'Real estate', template: 'real_estate', open: true },
    automotive: { label: 'Automotive', template: 'sales', open: false },
    education: { label: 'Education', template: 'lead_qualification', open: false },
    ecommerce: { label: 'Online shop', template: 'ecommerce', open: false },
    // Kept so that someone with another kind of business can still ask to be told when theirs opens.
    other: { label: 'Other business', template: 'receptionist', open: true },
};

const OPEN_INDUSTRIES = Object.keys(INDUSTRIES).filter((id) => INDUSTRIES[id].open);

module.exports = { COUNTRIES, INDUSTRIES, OPEN_INDUSTRIES };
