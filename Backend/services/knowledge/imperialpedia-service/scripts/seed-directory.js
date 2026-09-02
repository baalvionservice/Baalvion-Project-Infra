'use strict';

/**
 * Reference-data loader for the global business directory.
 *
 *   node scripts/seed-directory.js
 *
 * This ships PRODUCTION reference data, not fixtures: ISO 3166 countries, their principal
 * administrative divisions for the launch markets, major cities, and the category taxonomy.
 * It is idempotent — safe to re-run on every deploy to pick up newly added reference rows.
 *
 * It deliberately seeds NO businesses. Business records enter the system only through the
 * import pipeline (service/directory/importService.js) from licensed or first-party data.
 * Inventing business names, addresses or phone numbers would put fabricated listings on a
 * public, indexable domain, so there is no code path here that can do it.
 */

const db = require('../models');
const categoryService = require('../service/directory/categoryService');

// ISO 3166-1 country reference data. Extend as markets are onboarded; the loader keys on
// iso2, so adding a row here and re-running is all that is required.
const COUNTRIES = [
    { name: 'United States', official_name: 'United States of America', iso2: 'US', iso3: 'USA', numeric_code: '840', slug: 'united-states', phone_code: '+1', currency_code: 'USD', currency_name: 'US Dollar', default_locale: 'en-US' },
    { name: 'Canada', official_name: 'Canada', iso2: 'CA', iso3: 'CAN', numeric_code: '124', slug: 'canada', phone_code: '+1', currency_code: 'CAD', currency_name: 'Canadian Dollar', default_locale: 'en-CA' },
    { name: 'United Kingdom', official_name: 'United Kingdom of Great Britain and Northern Ireland', iso2: 'GB', iso3: 'GBR', numeric_code: '826', slug: 'united-kingdom', phone_code: '+44', currency_code: 'GBP', currency_name: 'Pound Sterling', default_locale: 'en-GB' },
    { name: 'Ireland', official_name: 'Republic of Ireland', iso2: 'IE', iso3: 'IRL', numeric_code: '372', slug: 'ireland', phone_code: '+353', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'en-IE' },
    { name: 'Germany', official_name: 'Federal Republic of Germany', iso2: 'DE', iso3: 'DEU', numeric_code: '276', slug: 'germany', phone_code: '+49', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'de-DE' },
    { name: 'France', official_name: 'French Republic', iso2: 'FR', iso3: 'FRA', numeric_code: '250', slug: 'france', phone_code: '+33', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'fr-FR' },
    { name: 'Spain', official_name: 'Kingdom of Spain', iso2: 'ES', iso3: 'ESP', numeric_code: '724', slug: 'spain', phone_code: '+34', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'es-ES' },
    { name: 'Italy', official_name: 'Italian Republic', iso2: 'IT', iso3: 'ITA', numeric_code: '380', slug: 'italy', phone_code: '+39', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'it-IT' },
    { name: 'Netherlands', official_name: 'Kingdom of the Netherlands', iso2: 'NL', iso3: 'NLD', numeric_code: '528', slug: 'netherlands', phone_code: '+31', currency_code: 'EUR', currency_name: 'Euro', default_locale: 'nl-NL' },
    { name: 'India', official_name: 'Republic of India', iso2: 'IN', iso3: 'IND', numeric_code: '356', slug: 'india', phone_code: '+91', currency_code: 'INR', currency_name: 'Indian Rupee', default_locale: 'en-IN' },
    { name: 'United Arab Emirates', official_name: 'United Arab Emirates', iso2: 'AE', iso3: 'ARE', numeric_code: '784', slug: 'united-arab-emirates', phone_code: '+971', currency_code: 'AED', currency_name: 'UAE Dirham', default_locale: 'en-AE' },
    { name: 'Saudi Arabia', official_name: 'Kingdom of Saudi Arabia', iso2: 'SA', iso3: 'SAU', numeric_code: '682', slug: 'saudi-arabia', phone_code: '+966', currency_code: 'SAR', currency_name: 'Saudi Riyal', default_locale: 'ar-SA' },
    { name: 'Singapore', official_name: 'Republic of Singapore', iso2: 'SG', iso3: 'SGP', numeric_code: '702', slug: 'singapore', phone_code: '+65', currency_code: 'SGD', currency_name: 'Singapore Dollar', default_locale: 'en-SG' },
    { name: 'Australia', official_name: 'Commonwealth of Australia', iso2: 'AU', iso3: 'AUS', numeric_code: '036', slug: 'australia', phone_code: '+61', currency_code: 'AUD', currency_name: 'Australian Dollar', default_locale: 'en-AU' },
    { name: 'New Zealand', official_name: 'New Zealand', iso2: 'NZ', iso3: 'NZL', numeric_code: '554', slug: 'new-zealand', phone_code: '+64', currency_code: 'NZD', currency_name: 'New Zealand Dollar', default_locale: 'en-NZ' },
    { name: 'South Africa', official_name: 'Republic of South Africa', iso2: 'ZA', iso3: 'ZAF', numeric_code: '710', slug: 'south-africa', phone_code: '+27', currency_code: 'ZAR', currency_name: 'South African Rand', default_locale: 'en-ZA' },
    { name: 'Japan', official_name: 'Japan', iso2: 'JP', iso3: 'JPN', numeric_code: '392', slug: 'japan', phone_code: '+81', currency_code: 'JPY', currency_name: 'Japanese Yen', default_locale: 'ja-JP' },
    { name: 'Brazil', official_name: 'Federative Republic of Brazil', iso2: 'BR', iso3: 'BRA', numeric_code: '076', slug: 'brazil', phone_code: '+55', currency_code: 'BRL', currency_name: 'Brazilian Real', default_locale: 'pt-BR' },
    { name: 'Mexico', official_name: 'United Mexican States', iso2: 'MX', iso3: 'MEX', numeric_code: '484', slug: 'mexico', phone_code: '+52', currency_code: 'MXN', currency_name: 'Mexican Peso', default_locale: 'es-MX' },
    { name: 'Nigeria', official_name: 'Federal Republic of Nigeria', iso2: 'NG', iso3: 'NGA', numeric_code: '566', slug: 'nigeria', phone_code: '+234', currency_code: 'NGN', currency_name: 'Nigerian Naira', default_locale: 'en-NG' },
];

// Principal administrative divisions for the launch markets. `type` carries the local
// vocabulary (state / province / emirate / prefecture) rather than forcing one label.
const REGIONS = [
    { country: 'US', name: 'California', type: 'state', code: 'CA' },
    { country: 'US', name: 'New York', type: 'state', code: 'NY' },
    { country: 'US', name: 'Texas', type: 'state', code: 'TX' },
    { country: 'US', name: 'Florida', type: 'state', code: 'FL' },
    { country: 'US', name: 'Illinois', type: 'state', code: 'IL' },
    { country: 'US', name: 'Washington', type: 'state', code: 'WA' },
    { country: 'US', name: 'Massachusetts', type: 'state', code: 'MA' },
    { country: 'US', name: 'Georgia', type: 'state', code: 'GA' },
    { country: 'CA', name: 'Ontario', type: 'province', code: 'ON' },
    { country: 'CA', name: 'British Columbia', type: 'province', code: 'BC' },
    { country: 'CA', name: 'Quebec', type: 'province', code: 'QC' },
    { country: 'GB', name: 'England', type: 'country', code: 'ENG' },
    { country: 'GB', name: 'Scotland', type: 'country', code: 'SCT' },
    { country: 'GB', name: 'Wales', type: 'country', code: 'WLS' },
    { country: 'GB', name: 'Northern Ireland', type: 'country', code: 'NIR' },
    { country: 'IN', name: 'Maharashtra', type: 'state', code: 'MH' },
    { country: 'IN', name: 'Delhi', type: 'union territory', code: 'DL' },
    { country: 'IN', name: 'Karnataka', type: 'state', code: 'KA' },
    { country: 'IN', name: 'Tamil Nadu', type: 'state', code: 'TN' },
    { country: 'IN', name: 'Telangana', type: 'state', code: 'TG' },
    { country: 'IN', name: 'Gujarat', type: 'state', code: 'GJ' },
    { country: 'IN', name: 'West Bengal', type: 'state', code: 'WB' },
    { country: 'AE', name: 'Dubai', type: 'emirate', code: 'DU' },
    { country: 'AE', name: 'Abu Dhabi', type: 'emirate', code: 'AZ' },
    { country: 'AE', name: 'Sharjah', type: 'emirate', code: 'SH' },
    { country: 'AU', name: 'New South Wales', type: 'state', code: 'NSW' },
    { country: 'AU', name: 'Victoria', type: 'state', code: 'VIC' },
    { country: 'AU', name: 'Queensland', type: 'state', code: 'QLD' },
    { country: 'SG', name: 'Central Region', type: 'region', code: 'CR' },
    { country: 'DE', name: 'Bavaria', type: 'state', code: 'BY' },
    { country: 'DE', name: 'Berlin', type: 'state', code: 'BE' },
    { country: 'FR', name: 'Île-de-France', type: 'region', code: 'IDF' },
    { country: 'ES', name: 'Community of Madrid', type: 'autonomous community', code: 'MD' },
    { country: 'IT', name: 'Lombardy', type: 'region', code: 'LOM' },
    { country: 'NL', name: 'North Holland', type: 'province', code: 'NH' },
    { country: 'IE', name: 'Leinster', type: 'province', code: 'L' },
    { country: 'JP', name: 'Tokyo', type: 'prefecture', code: '13' },
    { country: 'BR', name: 'São Paulo', type: 'state', code: 'SP' },
    { country: 'MX', name: 'Mexico City', type: 'federal entity', code: 'CMX' },
    { country: 'ZA', name: 'Gauteng', type: 'province', code: 'GP' },
    { country: 'ZA', name: 'Western Cape', type: 'province', code: 'WC' },
    { country: 'NG', name: 'Lagos', type: 'state', code: 'LA' },
    { country: 'SA', name: 'Riyadh Province', type: 'province', code: '01' },
    { country: 'NZ', name: 'Auckland', type: 'region', code: 'AUK' },
];

// Major cities per launch market. Coordinates are city-centre reference points used for
// distance-based duplicate detection and future map rendering.
const CITIES = [
    { country: 'US', region: 'California', name: 'San Francisco', latitude: 37.7749295, longitude: -122.4194155, timezone: 'America/Los_Angeles', population: 808437 },
    { country: 'US', region: 'California', name: 'Los Angeles', latitude: 34.0522342, longitude: -118.2436849, timezone: 'America/Los_Angeles', population: 3898747 },
    { country: 'US', region: 'California', name: 'San Diego', latitude: 32.715738, longitude: -117.1610838, timezone: 'America/Los_Angeles', population: 1386932 },
    { country: 'US', region: 'California', name: 'San Jose', latitude: 37.3382082, longitude: -121.8863286, timezone: 'America/Los_Angeles', population: 1013240 },
    { country: 'US', region: 'New York', name: 'New York City', latitude: 40.7127753, longitude: -74.0059728, timezone: 'America/New_York', population: 8804190 },
    { country: 'US', region: 'New York', name: 'Buffalo', latitude: 42.8864468, longitude: -78.8783689, timezone: 'America/New_York', population: 278349 },
    { country: 'US', region: 'Texas', name: 'Houston', latitude: 29.7604267, longitude: -95.3698028, timezone: 'America/Chicago', population: 2304580 },
    { country: 'US', region: 'Texas', name: 'Austin', latitude: 30.267153, longitude: -97.7430608, timezone: 'America/Chicago', population: 961855 },
    { country: 'US', region: 'Texas', name: 'Dallas', latitude: 32.7766642, longitude: -96.7969879, timezone: 'America/Chicago', population: 1304379 },
    { country: 'US', region: 'Florida', name: 'Miami', latitude: 25.7616798, longitude: -80.1917902, timezone: 'America/New_York', population: 442241 },
    { country: 'US', region: 'Illinois', name: 'Chicago', latitude: 41.8781136, longitude: -87.6297982, timezone: 'America/Chicago', population: 2746388 },
    { country: 'US', region: 'Washington', name: 'Seattle', latitude: 47.6062095, longitude: -122.3320708, timezone: 'America/Los_Angeles', population: 737015 },
    { country: 'US', region: 'Massachusetts', name: 'Boston', latitude: 42.3600825, longitude: -71.0588801, timezone: 'America/New_York', population: 675647 },
    { country: 'US', region: 'Georgia', name: 'Atlanta', latitude: 33.7489954, longitude: -84.3879824, timezone: 'America/New_York', population: 498715 },
    { country: 'CA', region: 'Ontario', name: 'Toronto', latitude: 43.653226, longitude: -79.3831843, timezone: 'America/Toronto', population: 2794356 },
    { country: 'CA', region: 'British Columbia', name: 'Vancouver', latitude: 49.2827291, longitude: -123.1207375, timezone: 'America/Vancouver', population: 662248 },
    { country: 'CA', region: 'Quebec', name: 'Montreal', latitude: 45.5018869, longitude: -73.5673919, timezone: 'America/Toronto', population: 1762949 },
    { country: 'GB', region: 'England', name: 'London', latitude: 51.5072178, longitude: -0.1275862, timezone: 'Europe/London', population: 8866180 },
    { country: 'GB', region: 'England', name: 'Manchester', latitude: 53.4807593, longitude: -2.2426305, timezone: 'Europe/London', population: 552858 },
    { country: 'GB', region: 'England', name: 'Birmingham', latitude: 52.4796992, longitude: -1.9026911, timezone: 'Europe/London', population: 1144919 },
    { country: 'GB', region: 'Scotland', name: 'Edinburgh', latitude: 55.9533456, longitude: -3.1883749, timezone: 'Europe/London', population: 506520 },
    { country: 'GB', region: 'Scotland', name: 'Glasgow', latitude: 55.8642, longitude: -4.2518, timezone: 'Europe/London', population: 635640 },
    { country: 'GB', region: 'Wales', name: 'Cardiff', latitude: 51.4816546, longitude: -3.1791934, timezone: 'Europe/London', population: 372089 },
    { country: 'GB', region: 'Northern Ireland', name: 'Belfast', latitude: 54.596391, longitude: -5.9301829, timezone: 'Europe/London', population: 345418 },
    { country: 'IN', region: 'Maharashtra', name: 'Mumbai', latitude: 19.0759837, longitude: 72.8776559, timezone: 'Asia/Kolkata', population: 12442373 },
    { country: 'IN', region: 'Maharashtra', name: 'Pune', latitude: 18.5204303, longitude: 73.8567437, timezone: 'Asia/Kolkata', population: 3124458 },
    { country: 'IN', region: 'Delhi', name: 'New Delhi', latitude: 28.6139391, longitude: 77.2090212, timezone: 'Asia/Kolkata', population: 16787941 },
    { country: 'IN', region: 'Karnataka', name: 'Bengaluru', latitude: 12.9715987, longitude: 77.5945627, timezone: 'Asia/Kolkata', population: 8443675 },
    { country: 'IN', region: 'Tamil Nadu', name: 'Chennai', latitude: 13.0826802, longitude: 80.2707184, timezone: 'Asia/Kolkata', population: 4646732 },
    { country: 'IN', region: 'Telangana', name: 'Hyderabad', latitude: 17.385044, longitude: 78.486671, timezone: 'Asia/Kolkata', population: 6809970 },
    { country: 'IN', region: 'Gujarat', name: 'Ahmedabad', latitude: 23.022505, longitude: 72.5713621, timezone: 'Asia/Kolkata', population: 5570585 },
    { country: 'IN', region: 'West Bengal', name: 'Kolkata', latitude: 22.572646, longitude: 88.363895, timezone: 'Asia/Kolkata', population: 4496694 },
    { country: 'AE', region: 'Dubai', name: 'Dubai', latitude: 25.2048493, longitude: 55.2707828, timezone: 'Asia/Dubai', population: 3331420 },
    { country: 'AE', region: 'Abu Dhabi', name: 'Abu Dhabi', latitude: 24.4538352, longitude: 54.3773438, timezone: 'Asia/Dubai', population: 1482816 },
    { country: 'AE', region: 'Sharjah', name: 'Sharjah', latitude: 25.3462553, longitude: 55.4211184, timezone: 'Asia/Dubai', population: 1274749 },
    { country: 'AU', region: 'New South Wales', name: 'Sydney', latitude: -33.8688197, longitude: 151.2092955, timezone: 'Australia/Sydney', population: 5312163 },
    { country: 'AU', region: 'Victoria', name: 'Melbourne', latitude: -37.8136276, longitude: 144.9630576, timezone: 'Australia/Melbourne', population: 5078193 },
    { country: 'AU', region: 'Queensland', name: 'Brisbane', latitude: -27.4697707, longitude: 153.0251235, timezone: 'Australia/Brisbane', population: 2568927 },
    { country: 'SG', region: 'Central Region', name: 'Singapore', latitude: 1.352083, longitude: 103.819836, timezone: 'Asia/Singapore', population: 5453600 },
    { country: 'DE', region: 'Bavaria', name: 'Munich', latitude: 48.1351253, longitude: 11.5819806, timezone: 'Europe/Berlin', population: 1488202 },
    { country: 'DE', region: 'Berlin', name: 'Berlin', latitude: 52.5200066, longitude: 13.404954, timezone: 'Europe/Berlin', population: 3677472 },
    { country: 'FR', region: 'Île-de-France', name: 'Paris', latitude: 48.856614, longitude: 2.3522219, timezone: 'Europe/Paris', population: 2102650 },
    { country: 'ES', region: 'Community of Madrid', name: 'Madrid', latitude: 40.4167754, longitude: -3.7037902, timezone: 'Europe/Madrid', population: 3305408 },
    { country: 'IT', region: 'Lombardy', name: 'Milan', latitude: 45.4642035, longitude: 9.189982, timezone: 'Europe/Rome', population: 1371498 },
    { country: 'NL', region: 'North Holland', name: 'Amsterdam', latitude: 52.3675734, longitude: 4.9041389, timezone: 'Europe/Amsterdam', population: 921402 },
    { country: 'IE', region: 'Leinster', name: 'Dublin', latitude: 53.3498053, longitude: -6.2603097, timezone: 'Europe/Dublin', population: 592713 },
    { country: 'JP', region: 'Tokyo', name: 'Tokyo', latitude: 35.6761919, longitude: 139.6503106, timezone: 'Asia/Tokyo', population: 13960236 },
    { country: 'BR', region: 'São Paulo', name: 'São Paulo', latitude: -23.5557714, longitude: -46.6395571, timezone: 'America/Sao_Paulo', population: 12325232 },
    { country: 'MX', region: 'Mexico City', name: 'Mexico City', latitude: 19.4326077, longitude: -99.133208, timezone: 'America/Mexico_City', population: 9209944 },
    { country: 'ZA', region: 'Gauteng', name: 'Johannesburg', latitude: -26.2041028, longitude: 28.0473051, timezone: 'Africa/Johannesburg', population: 5635127 },
    { country: 'ZA', region: 'Western Cape', name: 'Cape Town', latitude: -33.9248685, longitude: 18.4240553, timezone: 'Africa/Johannesburg', population: 4617560 },
    { country: 'NG', region: 'Lagos', name: 'Lagos', latitude: 6.5243793, longitude: 3.3792057, timezone: 'Africa/Lagos', population: 15388000 },
    { country: 'SA', region: 'Riyadh Province', name: 'Riyadh', latitude: 24.7135517, longitude: 46.6752957, timezone: 'Asia/Riyadh', population: 7676654 },
    { country: 'NZ', region: 'Auckland', name: 'Auckland', latitude: -36.8484597, longitude: 174.7633315, timezone: 'Pacific/Auckland', population: 1440300 },
];

// Category taxonomy. Data, never hardcoded constants elsewhere — admins extend the tree at
// runtime and the loader picks up additions here on the next run.
const CATEGORY_TREE = [
    { name: 'Restaurants', icon: 'utensils', children: ['Indian Restaurants', 'Italian Restaurants', 'Chinese Restaurants', 'Japanese Restaurants', 'Mexican Restaurants', 'Cafes & Coffee Shops', 'Fast Food', 'Bakeries'] },
    { name: 'Hotels & Accommodation', icon: 'bed', children: ['Luxury Hotels', 'Budget Hotels', 'Resorts', 'Serviced Apartments', 'Bed & Breakfast', 'Hostels'] },
    { name: 'Legal Services', icon: 'scale', children: ['Criminal Lawyers', 'Family Lawyers', 'Corporate Lawyers', 'Immigration Lawyers', 'Personal Injury Lawyers', 'Property Lawyers', 'Notaries'] },
    { name: 'Health & Medical', icon: 'stethoscope', children: ['Dentists', 'General Practitioners', 'Dermatologists', 'Physiotherapists', 'Opticians', 'Pharmacies', 'Veterinarians'] },
    { name: 'Home Services', icon: 'wrench', children: ['Plumbers', 'Electricians', 'Painters & Decorators', 'Roofing Contractors', 'Locksmiths', 'Cleaning Services', 'Pest Control', 'Landscaping'] },
    { name: 'Financial Services', icon: 'landmark', children: ['Accountants', 'Financial Advisors', 'Insurance Brokers', 'Mortgage Brokers', 'Tax Consultants', 'Banks & Credit Unions'] },
    { name: 'Automotive', icon: 'car', children: ['Car Dealerships', 'Auto Repair', 'Tyre Services', 'Car Rental', 'Driving Schools', 'Car Wash & Detailing'] },
    { name: 'Beauty & Wellness', icon: 'sparkles', children: ['Hair Salons', 'Barbershops', 'Nail Salons', 'Spas', 'Gyms & Fitness Centres', 'Yoga Studios', 'Massage Therapy'] },
    { name: 'Professional Services', icon: 'briefcase', children: ['Marketing Agencies', 'IT Services', 'Web Design', 'Architects', 'Interior Designers', 'Recruitment Agencies', 'Translation Services'] },
    { name: 'Education & Training', icon: 'graduation-cap', children: ['Schools', 'Universities & Colleges', 'Language Schools', 'Tutoring Services', 'Vocational Training', 'Music Schools'] },
    { name: 'Retail & Shopping', icon: 'shopping-bag', children: ['Supermarkets', 'Clothing Stores', 'Electronics Stores', 'Furniture Stores', 'Jewellery Stores', 'Bookshops', 'Florists'] },
    { name: 'Real Estate', icon: 'building', children: ['Estate Agents', 'Property Management', 'Commercial Real Estate', 'Property Developers'] },
    { name: 'Events & Entertainment', icon: 'party-popper', children: ['Event Venues', 'Wedding Planners', 'Photographers', 'Caterers', 'Cinemas', 'Nightclubs'] },
    { name: 'Transport & Logistics', icon: 'truck', children: ['Courier Services', 'Removals & Storage', 'Freight Forwarders', 'Taxi Services'] },
];

// --- loaders --------------------------------------------------------------------------
// Every loader is findOrCreate-based, so re-running only inserts what is genuinely new.

async function loadCountries() {
    const byIso = {};
    for (const c of COUNTRIES) {
        const [row] = await db.DirectoryCountry.findOrCreate({ where: { iso2: c.iso2 }, defaults: c });
        byIso[c.iso2] = row;
    }
    return byIso;
}

async function loadRegions(countryByIso) {
    const { slugify } = require('../service/directory/normalizationService');
    const byKey = {};
    for (const r of REGIONS) {
        const country = countryByIso[r.country];
        if (!country) continue;
        const slug = slugify(r.name, 'region');
        const [row] = await db.DirectoryRegion.findOrCreate({
            where: { country_id: country.id, slug },
            defaults: { country_id: country.id, name: r.name, slug, type: r.type, code: r.code },
        });
        byKey[`${r.country}:${r.name}`] = row;
    }
    return byKey;
}

async function loadCities(countryByIso, regionByKey) {
    const { slugify } = require('../service/directory/normalizationService');
    let count = 0;
    for (const c of CITIES) {
        const country = countryByIso[c.country];
        const region = regionByKey[`${c.country}:${c.region}`];
        if (!country) continue;
        const slug = slugify(c.name, 'city');
        await db.DirectoryCity.findOrCreate({
            where: { country_id: country.id, slug },
            defaults: {
                country_id: country.id,
                region_id: region ? region.id : null,
                name: c.name,
                slug,
                latitude: c.latitude,
                longitude: c.longitude,
                timezone: c.timezone,
                population: c.population || null,
            },
        });
        count += 1;
    }
    return count;
}

async function loadCategories() {
    let count = 0;
    for (const [i, parent] of CATEGORY_TREE.entries()) {
        let parentRow = await db.DirectoryCategory.findOne({ where: { name: parent.name, parent_id: null } });
        if (!parentRow) {
            parentRow = await categoryService.createCategory(db, { name: parent.name, icon: parent.icon, sortOrder: i });
        }
        count += 1;
        for (const [j, childName] of parent.children.entries()) {
            const existing = await db.DirectoryCategory.findOne({ where: { name: childName, parent_id: parentRow.id } });
            if (!existing) {
                await categoryService.createCategory(db, { name: childName, parentId: parentRow.id, sortOrder: j });
            }
            count += 1;
        }
    }
    return count;
}

// Recompute the denormalised business_count rollups that listing pages and the indexability
// rules read. Cheap here; in production this is the directory stats worker's job.
async function refreshCounts() {
    const q = (sql) => db.sequelize.query(sql);
    await q(`UPDATE imperialpedia.directory_cities SET business_count = 0`);
    await q(`UPDATE imperialpedia.directory_regions SET business_count = 0`);
    await q(`UPDATE imperialpedia.directory_countries SET business_count = 0`);
    await q(`UPDATE imperialpedia.directory_categories SET business_count = 0`);
    await q(`
        UPDATE imperialpedia.directory_cities c SET business_count = s.n
          FROM (SELECT city_id, COUNT(*) n FROM imperialpedia.directory_businesses
                 WHERE status = 'active' AND city_id IS NOT NULL GROUP BY city_id) s
         WHERE s.city_id = c.id
    `);
    await q(`
        UPDATE imperialpedia.directory_regions r SET business_count = s.n
          FROM (SELECT region_id, COUNT(*) n FROM imperialpedia.directory_businesses
                 WHERE status = 'active' AND region_id IS NOT NULL GROUP BY region_id) s
         WHERE s.region_id = r.id
    `);
    await q(`
        UPDATE imperialpedia.directory_countries co SET business_count = s.n
          FROM (SELECT country_id, COUNT(*) n FROM imperialpedia.directory_businesses
                 WHERE status = 'active' GROUP BY country_id) s
         WHERE s.country_id = co.id
    `);
    await q(`
        UPDATE imperialpedia.directory_categories cat SET business_count = s.n
          FROM (SELECT bc.category_id, COUNT(*) n
                  FROM imperialpedia.directory_business_categories bc
                  JOIN imperialpedia.directory_businesses b ON b.id = bc.business_id
                 WHERE b.status = 'active' GROUP BY bc.category_id) s
         WHERE s.category_id = cat.id
    `);
}

async function seed() {
    const countryByIso = await loadCountries();
    console.log(`countries loaded: ${Object.keys(countryByIso).length}`);

    const regionByKey = await loadRegions(countryByIso);
    console.log(`regions loaded: ${Object.keys(regionByKey).length}`);

    const cityCount = await loadCities(countryByIso, regionByKey);
    console.log(`cities loaded: ${cityCount}`);

    const categoryCount = await loadCategories();
    console.log(`categories loaded: ${categoryCount}`);

    await refreshCounts();
    console.log('rollup counts refreshed');
    console.log('No businesses seeded — business records enter only via the import pipeline.');
}

if (require.main === module) {
    seed()
        .then(() => db.sequelize.close())
        .then(() => { console.log('directory reference data loaded'); process.exit(0); })
        .catch((err) => { console.error('directory seed failed:', err); process.exit(1); });
}

module.exports = { seed, refreshCounts, loadCountries, loadRegions, loadCities, loadCategories, COUNTRIES, REGIONS, CITIES, CATEGORY_TREE };
