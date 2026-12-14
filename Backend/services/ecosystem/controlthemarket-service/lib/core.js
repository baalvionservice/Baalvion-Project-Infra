'use strict';
const crypto = require('crypto');
const { Pool, types } = require('pg');
const config = require('../config');

types.setTypeParser(20, Number); // bigint ids and paise stay well inside the safe integer range

const pool = new Pool({ ...config.db, max: 10 });
const q = async (sql, params) => (await pool.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];

/** Runs fn inside one transaction; fn receives the same q/one helpers bound to it. */
async function tx(fn) {
  const client = await pool.connect();
  const t = {
    q: async (sql, params) => (await client.query(sql, params)).rows,
    one: async (sql, params) => (await client.query(sql, params)).rows[0],
  };
  try {
    await client.query('BEGIN');
    const result = await fn(t);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code, message) => { throw new HttpError(status, code, message); };
const found = (row, what) => row || fail(404, 'NOT_FOUND', `${what} not found`);

const audit = (db, actor, action, subject, detail = {}) =>
  db.q('INSERT INTO ctmarket.audit_events (actor_id, action, subject, detail) VALUES ($1,$2,$3,$4)', [actor, action, subject, detail]);
const notify = (db, userId, title, body) =>
  db.q('INSERT INTO ctmarket.notifications (user_id, title, body, email_state) VALUES ($1,$2,$3,$4)', [userId, title, body, config.email.on ? 'queued' : 'none']);

function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.payoutKey, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}
function decrypt(text) {
  const raw = Buffer.from(text, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.payoutKey, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
}

module.exports = { pool, q, one, tx, db: { q, one }, HttpError, fail, found, audit, notify, encrypt, decrypt };
