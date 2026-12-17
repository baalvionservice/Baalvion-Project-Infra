'use strict';
// A short-lived public link to one video, for platforms that download the file instead of taking an upload.
const crypto = require('crypto');
const path = require('path');
const config = require('../config');

const LIFETIME = 60 * 60; // seconds
const sign = (name, expires) => crypto.createHmac('sha256', config.payoutKey).update(`media:${name}:${expires}`).digest('hex');

function mediaLink(file) {
  const name = path.basename(file);
  const expires = Math.floor(Date.now() / 1000) + LIFETIME;
  return `${config.siteUrl}/api/public/media/${encodeURIComponent(name)}?expires=${expires}&sig=${sign(name, expires)}`;
}

function validMediaLink(name, expires, signature) {
  if (name !== path.basename(name) || !(Number(expires) > Date.now() / 1000)) return false;
  const wanted = Buffer.from(sign(name, Number(expires)));
  const given = Buffer.from(String(signature));
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
}

module.exports = { mediaLink, validMediaLink };
