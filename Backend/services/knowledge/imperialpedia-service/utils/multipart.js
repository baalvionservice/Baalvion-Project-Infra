'use strict';

// Minimal, dependency-free multipart/form-data parser using only Node built-ins.
//
// A CommonJS twin of commerce-service/utils/multipart.js — services in this monorepo cannot
// require each other's utils, and adding multer/busboy to this service for one endpoint would
// be a new dependency (and a new attack surface) for a job Node can already do.
//
// express.json() skips non-JSON content types, so a multipart request reaches the handler with
// its stream intact; it is buffered here and split on the MIME boundary, binary-safe.

/**
 * Reads the raw request body into a Buffer, with a HARD size cap.
 *
 * The cap is enforced while streaming and destroys the request on breach, so an oversized
 * upload costs the bytes received so far rather than being buffered in full and then rejected.
 * That is the difference between a rejected upload and a memory-exhaustion vector.
 */
function readRawBody(req, limitBytes) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > limitBytes) {
                reject(Object.assign(new Error('Payload too large'), {
                    status: 413, code: 'PAYLOAD_TOO_LARGE',
                }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

/** Parses a multipart buffer into `[{ name, filename, contentType, data }]`. */
function parseMultipart(buffer, contentTypeHeader) {
    const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentTypeHeader || '');
    if (!match) {
        throw Object.assign(new Error('Missing multipart boundary'), { status: 400, code: 'BAD_MULTIPART' });
    }
    const marker = Buffer.from(`--${(match[1] || match[2]).trim()}`);

    const parts = [];
    let start = buffer.indexOf(marker);
    while (start !== -1) {
        const next = buffer.indexOf(marker, start + marker.length);
        if (next === -1) break;

        let segStart = start + marker.length;
        // A closing boundary is "--boundary--": the two bytes after the marker are "--".
        if (buffer[segStart] === 0x2d && buffer[segStart + 1] === 0x2d) break;
        segStart += 2;              // skip the CRLF after the boundary
        const segEnd = next - 2;    // strip the CRLF before the next boundary
        if (segEnd <= segStart) { start = next; continue; }

        const headerEnd = buffer.indexOf('\r\n\r\n', segStart);
        if (headerEnd === -1 || headerEnd > segEnd) { start = next; continue; }

        const headers = buffer.subarray(segStart, headerEnd).toString('utf8');
        const data = buffer.subarray(headerEnd + 4, segEnd);

        const nameMatch = /name="([^"]*)"/i.exec(headers);
        const filenameMatch = /filename="([^"]*)"/i.exec(headers);
        const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headers);

        parts.push({
            name: nameMatch ? nameMatch[1] : null,
            // Carried for display only. It is NEVER used to build a storage path.
            filename: filenameMatch ? filenameMatch[1] : null,
            // The client's CLAIM about the content type. Treated as untrusted input and
            // verified against the file's magic bytes downstream.
            contentType: typeMatch ? typeMatch[1].trim() : null,
            data,
        });
        start = next;
    }
    return parts;
}

module.exports = { readRawBody, parseMultipart };
