'use strict';

// Reads and writes typed business attributes.
//
// The value of a definition-driven attribute system is entirely in this file: it is the ONE
// place that knows which column a `data_type` maps to. Everywhere else — importer, owner
// edits, admin, the profile DTO — works in terms of `{ key, value }` and never touches
// value_boolean/value_text/value_number directly.

class AttributeError extends Error {
    constructor(message, code = 'INVALID_ATTRIBUTE') {
        super(message);
        this.status = 422;
        this.code = code;
    }
}

const COLUMN_FOR_TYPE = {
    boolean: 'value_boolean',
    text: 'value_text',
    number: 'value_number',
    // An enum is stored as text and constrained by the definition's allowed_values.
    enum: 'value_text',
};

/** Reads the authoritative value for a row, according to its definition's type. */
function readValue(row, definition) {
    const type = (definition && definition.data_type) || 'boolean';
    switch (type) {
        case 'boolean': return row.value_boolean;
        case 'number': return row.value_number === null || row.value_number === undefined
            ? null : Number(row.value_number);
        case 'text':
        case 'enum': return row.value_text;
        default: return null;
    }
}

/**
 * Coerces and validates an incoming value against its definition, returning the column patch.
 *
 * Strict rather than forgiving: a value that does not fit its declared type is rejected, not
 * coerced into something plausible. "maybe" silently becoming `true` is how an accessibility
 * flag ends up asserting something the business never said.
 */
function toColumns(definition, value) {
    const type = definition.data_type || 'boolean';
    const column = COLUMN_FOR_TYPE[type];
    if (!column) throw new AttributeError(`Unknown attribute data_type "${type}"`);

    const patch = { value_boolean: null, value_text: null, value_number: null };
    if (value === null || value === undefined || value === '') return patch; // explicit "unset"

    switch (type) {
        case 'boolean': {
            if (typeof value === 'boolean') { patch.value_boolean = value; break; }
            const s = String(value).toLowerCase();
            if (['true', '1', 'yes'].includes(s)) { patch.value_boolean = true; break; }
            if (['false', '0', 'no'].includes(s)) { patch.value_boolean = false; break; }
            throw new AttributeError(`"${definition.key}" expects a boolean, got "${value}"`);
        }
        case 'number': {
            const n = Number(value);
            if (!Number.isFinite(n)) throw new AttributeError(`"${definition.key}" expects a number`);
            patch.value_number = n;
            break;
        }
        case 'enum': {
            const allowed = definition.allowed_values || [];
            if (!allowed.includes(value)) {
                throw new AttributeError(
                    `"${definition.key}" must be one of: ${allowed.join(', ')}`, 'ATTRIBUTE_VALUE_NOT_ALLOWED');
            }
            patch.value_text = String(value);
            break;
        }
        case 'text': {
            const s = String(value);
            if (s.length > 500) throw new AttributeError(`"${definition.key}" exceeds 500 characters`);
            patch.value_text = s;
            break;
        }
        default:
            throw new AttributeError(`Unknown attribute data_type "${type}"`);
    }
    return patch;
}

/**
 * Display shape for a profile: only attributes that carry a real value.
 *
 * An attribute explicitly set to `false` IS a real value and is kept — "no wheelchair access"
 * is information a visitor needs, and dropping it would leave the reader unable to tell it
 * from "unknown". Only null/undefined is treated as absent.
 */
function forDisplay(rows = []) {
    return rows
        .map((row) => {
            const definition = row.definition;
            if (!definition || definition.is_active === false) return null;
            const value = readValue(row, definition);
            if (value === null || value === undefined) return null;
            return {
                key: definition.key,
                label: definition.label,
                group: definition.group_name || null,
                type: definition.data_type,
                value,
            };
        })
        .filter(Boolean)
        .sort((a, b) => (a.group || '').localeCompare(b.group || '') || a.label.localeCompare(b.label));
}

/** Groups display attributes for a sectioned UI. Ungrouped attributes land under "Other". */
function grouped(displayAttributes = []) {
    const groups = new Map();
    for (const attr of displayAttributes) {
        const key = attr.group || 'Other';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(attr);
    }
    return [...groups.entries()].map(([name, items]) => ({ name, items }));
}

/** Upsert one attribute, resolving the definition by key. */
async function setAttribute(db, businessId, key, value, {
    sourceLayer = 'admin', providerId = null, transaction = null,
} = {}) {
    const definition = await db.DirectoryAttributeDefinition.findOne({ where: { key }, transaction });
    if (!definition) throw new AttributeError(`Unknown attribute "${key}"`, 'UNKNOWN_ATTRIBUTE');
    if (!definition.is_active) throw new AttributeError(`Attribute "${key}" is not active`);

    const patch = toColumns(definition, value);
    const [row, created] = await db.DirectoryBusinessAttribute.findOrCreate({
        where: { business_id: businessId, definition_id: definition.id },
        defaults: { business_id: businessId, definition_id: definition.id, ...patch, source_layer: sourceLayer, provider_id: providerId },
        transaction,
    });
    if (!created) await row.update({ ...patch, source_layer: sourceLayer, provider_id: providerId }, { transaction });
    return row;
}

module.exports = {
    AttributeError, COLUMN_FOR_TYPE,
    readValue, toColumns, forDisplay, grouped, setAttribute,
};
