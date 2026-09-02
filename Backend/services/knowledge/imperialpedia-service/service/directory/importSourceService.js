'use strict';

const path = require('path');
const fs = require('fs');
const { createAdapter } = require('./adapters');

// Turns a batch's stored source_config into a live adapter.
//
// The path check here is a security boundary, not a convenience. An admin-supplied path is
// untrusted input: without it, "../../../../etc/passwd" or a symlink pointing outside the
// import directory would let an authenticated admin stream arbitrary server files into the
// database (and, via listings, out to the public web).

/**
 * Resolves a caller-supplied source path inside the configured import directory.
 * Throws if it escapes, does not exist, or is not a regular file.
 */
function resolveSourcePath(relativePath) {
    if (!relativePath || typeof relativePath !== 'string') {
        throw Object.assign(new Error('source path is required'), { status: 422 });
    }
    if (relativePath.includes('\0')) {
        throw Object.assign(new Error('invalid source path'), { status: 422 });
    }

    // Resolved per call, from env, so this module stays importable without the service's
    // full boot-time configuration.
    const root = path.resolve(process.env.DIRECTORY_IMPORT_SOURCE_DIR || '/var/lib/imperialpedia/imports');
    const candidate = path.resolve(root, relativePath);

    // Compare against root + separator so "/imports-evil" cannot pass a prefix check on
    // "/imports".
    if (candidate !== root && !candidate.startsWith(root + path.sep)) {
        throw Object.assign(new Error('source path escapes the import directory'), { status: 422 });
    }

    // realpath resolves symlinks — a symlink inside the directory pointing outside it would
    // otherwise defeat the check above.
    let real;
    try {
        real = fs.realpathSync(candidate);
    } catch {
        throw Object.assign(new Error('source file not found'), { status: 422 });
    }
    const realRoot = fs.realpathSync(root);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) {
        throw Object.assign(new Error('source path escapes the import directory'), { status: 422 });
    }
    if (!fs.statSync(real).isFile()) {
        throw Object.assign(new Error('source path is not a file'), { status: 422 });
    }
    return real;
}

/**
 * Builds the adapter for a batch.
 *
 * Configuration is layered, most specific last: the PROVIDER row supplies the defaults
 * (format, field mapping, adapter options) and the BATCH may override them for a one-off
 * file. That layering is what lets a new provider be added as configuration rather than code.
 */
function createAdapterForBatch(batch, provider = null) {
    const cfg = batch.source_config || {};
    const providerOptions = (provider && provider.adapter_options) || {};
    const format = cfg.format || (provider && (provider.adapter || provider.source_type)) || batch.source_type;

    const columnMapping = {
        ...((provider && provider.field_mapping) || {}),
        ...(cfg.columnMapping || {}),
    };

    // An API provider has no file to resolve — its adapter is constructed from credentials
    // and paging options instead.
    if (format === 'api') {
        return createAdapter(format, {
            columnMapping,
            ...providerOptions,
            ...cfg,
        });
    }

    const filePath = resolveSourcePath(cfg.path || batch.source_name);
    return createAdapter(format, {
        filePath,
        delimiter: cfg.delimiter || providerOptions.delimiter || ',',
        quote: cfg.quote || providerOptions.quote || '"',
        hasHeader: cfg.hasHeader !== undefined ? cfg.hasHeader : providerOptions.hasHeader !== false,
        columnMapping,
    });
}

module.exports = { resolveSourcePath, createAdapterForBatch };
