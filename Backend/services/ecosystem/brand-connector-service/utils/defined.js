'use strict';

/**
 * A copy of `values` without the fields that are undefined, so a form that leaves a field out
 * does not overwrite it. Builds a new object rather than deleting keys from the input.
 */
module.exports = function definedOnly(values) {
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
};
