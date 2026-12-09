'use strict';
// A connector offers: scopes, authorizeUrl, exchange, accounts, publish, cannot, and where the
// platform allows: refresh, revoke, check, metrics, followers. Nothing outside this folder knows a
// platform's request format.
const { facebook, instagram } = require('./meta');
const youtube = require('./youtube');
const tiktok = require('./tiktok');
const linkedin = require('./linkedin');
const x = require('./x');
const pinterest = require('./pinterest');

const CONNECTORS = { instagram, facebook, youtube, tiktok, linkedin, x, pinterest };
const get = (id) => CONNECTORS[id] || null;
const names = () => Object.keys(CONNECTORS);

module.exports = { get, names };
