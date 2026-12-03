'use strict';
// A loose "looks like one address" check for values that are looked up or stored, never mailed
// as-is (outgoing mail uses the stricter pattern in supportMail). Each domain label excludes the
// dot and the length is capped first, so a hostile value cannot make the match backtrack.
const SHAPE = /^[^\s@<>"]+@(?:[^\s@<>".]+\.)+[^\s@<>".]+$/;
const looksLikeEmail = (v) => typeof v === 'string' && v.length <= 254 && SHAPE.test(v);

module.exports = { looksLikeEmail };
