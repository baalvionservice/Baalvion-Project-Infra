'use strict';

// Validation for an owner-chosen brand accent.
//
// The colour is picked by a human in a colour input, so it can be anything — including values
// that are unreadable against the page. This module is the gate: a colour that would fail
// WCAG AA is REJECTED at write time with a message the owner can act on, rather than accepted
// and silently ignored at render, which would look like a bug to them.
//
// Contrast is computed, not eyeballed. The same relative-luminance formula the WCAG spec
// defines, against the directory's own background token.

// --background: 0 0% 100%
const PAGE_BACKGROUND = '#ffffff';
// AA for normal text. The accent is used on small uppercase kickers, which is where
// legibility is hardest, so the stricter text threshold applies rather than the 3:1 one for
// large text or graphics.
const MIN_CONTRAST = 4.5;

const HEX = /^#[0-9a-fA-F]{6}$/;

class AccentError extends Error {
    constructor(message, code = 'INVALID_ACCENT') {
        super(message);
        this.status = 422;
        this.code = code;
    }
}

const toLinear = (channel) => (channel <= 0.03928
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);

/** WCAG relative luminance. */
function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG contrast ratio between two hex colours. */
function contrastRatio(a, b) {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Validates and normalises an owner accent.
 *
 * `null` clears it — an owner removing their accent is a legitimate action, not an error.
 */
function validateAccent(value) {
    if (value === null || value === undefined || String(value).trim() === '') return null;

    const hex = String(value).trim().toLowerCase();
    if (!HEX.test(hex)) {
        throw new AccentError('Enter a colour as a 6-digit hex value, for example #b91c1c');
    }

    const ratio = contrastRatio(hex, PAGE_BACKGROUND);
    if (ratio < MIN_CONTRAST) {
        // Told plainly, with the number, so the owner can choose a darker shade rather than
        // wondering why their colour "did not save".
        throw new AccentError(
            `That colour is too light to read on the page (${ratio.toFixed(1)}:1, needs at least `
            + `${MIN_CONTRAST}:1). Choose a darker shade.`,
            'ACCENT_CONTRAST_TOO_LOW',
        );
    }
    return hex;
}

/**
 * Whether an accent may actually be RENDERED.
 *
 * Belt and braces on top of write-time validation: the accent only shows for a listing that
 * is currently claimed, so revoking a claim also retires the branding, and a stored value that
 * somehow fails contrast is dropped rather than displayed.
 */
function renderableAccent(business) {
    const value = business?.owner_accent_color;
    if (!value || !HEX.test(value)) return null;
    if (!business.claimed_by_claim_id) return null;
    if (contrastRatio(value, PAGE_BACKGROUND) < MIN_CONTRAST) return null;
    return value;
}

module.exports = {
    PAGE_BACKGROUND, MIN_CONTRAST, AccentError,
    luminance, contrastRatio, validateAccent, renderableAccent,
};
