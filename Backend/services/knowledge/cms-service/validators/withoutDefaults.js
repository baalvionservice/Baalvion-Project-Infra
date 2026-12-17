'use strict';
const { z } = require('zod');

// zod 4 fills in .default() values even for optional fields. An update must leave a field that was not
// sent untouched, so update forms are built from the create fields without their defaults.
const withoutDefault = (field) => {
    if (field instanceof z.ZodDefault || field instanceof z.ZodPrefault) return withoutDefault(field.unwrap());
    if (field instanceof z.ZodOptional) return withoutDefault(field.unwrap()).optional();
    return field;
};
const withoutDefaults = (schema) => schema.extend(Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => [key, withoutDefault(field)])));

module.exports = { withoutDefault, withoutDefaults };
