'use strict';
/**
 * Vessel-to-jurisdiction resolver.
 *
 * Takes an incident and a ship — usually just an IMO number — and returns the
 * conventions that govern it, the forums that may hear it, and the limitation
 * periods that will end it. The vessel facts come from the tradeops registry we
 * already hold; the legal reasoning is in @baalvion/maritime-jurisdiction so it
 * stays testable and free of any database.
 *
 * The output is triage for a lawyer, never advice for a claimant. Every
 * response carries that disclaimer, and the endpoint refuses to guess a flag
 * state it cannot look up.
 */
const db = require('../models');
const { resolve, CONVENTIONS, RATIFICATIONS_VERIFIED_ON, RATIFICATIONS_SOURCE } =
    require('@baalvion/maritime-jurisdiction');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const INCIDENT_TYPES = new Set([
    'seafarer_injury', 'seafarer_death', 'crew_wages', 'repatriation',
    'passenger_injury', 'passenger_death', 'cargo_loss', 'cargo_damage',
    'collision', 'oil_pollution', 'bunker_pollution', 'salvage', 'general_average',
]);

const CLAIMANT_ROLES = new Set([
    'seafarer', 'passenger', 'cargo_interest', 'shipowner', 'salvor', 'third_party',
]);

/** IMO numbers are seven digits; anything else is a lookup that will never hit. */
const isImo = (s) => /^\d{7}$/.test(String(s || '').trim());

async function findVessel(req) {
    const { imo_number: imo, vessel_id: vesselId, vessel_name: name } = req.body || {};
    const where = {};
    if (vesselId) where.id = vesselId;
    else if (imo) {
        if (!isImo(imo)) throw new AppError('VALIDATION_ERROR', 'imo_number must be seven digits', 400);
        where.imo_number = String(imo).trim();
    } else if (name) where.name = String(name).trim();
    else return null;

    // Tenant scoping mirrors the rest of the service: a non-admin only reads
    // vessels inside their own tenant.
    const tenantId = req.tenantId || (req.auth && req.auth.tenant_id);
    if (tenantId) where.tenant_id = tenantId;

    return db.Vessel.findOne({ where });
}

exports.resolveIncident = async (req, res, next) => {
    try {
        const body = req.body || {};
        const incident = body.incident || {};

        if (!INCIDENT_TYPES.has(incident.type)) {
            throw new AppError('VALIDATION_ERROR', `incident.type must be one of: ${[...INCIDENT_TYPES].join(', ')}`, 400);
        }
        if (!CLAIMANT_ROLES.has(incident.claimant_role)) {
            throw new AppError('VALIDATION_ERROR', `incident.claimant_role must be one of: ${[...CLAIMANT_ROLES].join(', ')}`, 400);
        }

        const record = await findVessel(req);

        // Explicit vessel facts win over the registry, so a claim can be triaged
        // for a ship we have never carried cargo on. Where neither supplies a
        // flag, the resolver reports that rather than assuming one.
        const supplied = body.vessel || {};
        const vessel = {
            imoNumber: supplied.imo_number || record?.imo_number || undefined,
            name: supplied.name || record?.name || undefined,
            flagCountry: supplied.flag_country || record?.flag_country || undefined,
            operatorName: supplied.operator_name || record?.operator_name || undefined,
            vesselType: supplied.vessel_type || record?.vessel_type || undefined,
            yearBuilt: supplied.year_built || record?.year_built || undefined,
        };

        const result = resolve({
            vessel,
            incident: {
                type: incident.type,
                claimantRole: incident.claimant_role,
                incidentDate: incident.incident_date,
                locationType: incident.location_type,
                locationCountry: incident.location_country,
                claimantNationality: incident.claimant_nationality,
                operatorDomicile: incident.operator_domicile,
                contractForum: incident.contract_forum,
                departureCountry: incident.departure_country,
                destinationCountry: incident.destination_country,
            },
        });

        return sendSuccess(req, res, {
            ...result,
            vessel_matched: Boolean(record),
            vessel: {
                imo_number: vessel.imoNumber,
                name: vessel.name,
                flag_country: vessel.flagCountry,
                operator_name: vessel.operatorName,
            },
            ratifications_verified_on: RATIFICATIONS_VERIFIED_ON,
            ratifications_source: RATIFICATIONS_SOURCE,
        });
    } catch (err) {
        return next(err);
    }
};

/** The instrument registry, so a client can render the reference without guessing. */
exports.listConventions = async (req, res, next) => {
    try {
        return sendSuccess(req, res, {
            conventions: Object.values(CONVENTIONS),
            ratifications_verified_on: RATIFICATIONS_VERIFIED_ON,
            ratifications_source: RATIFICATIONS_SOURCE,
        });
    } catch (err) {
        return next(err);
    }
};
