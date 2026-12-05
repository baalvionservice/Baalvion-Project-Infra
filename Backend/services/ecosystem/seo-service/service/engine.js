'use strict';
const { spawn } = require('node:child_process');
const config = require('../config/appConfig');

/** Runs the Python audit. It gets no secrets: it reads pages written by strangers. */
/** Only what the browser needs to be found, and only when it is switched on. */
const renderEnv = () => (config.engine.render
    ? Object.fromEntries(['SEO_RENDER', 'SEO_RENDER_SANDBOX', 'PLAYWRIGHT_BROWSERS_PATH', 'HOME'].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])))
    : {});

function runEngine(url, maxPages, { command = config.engine.python, args, timeoutMs = config.engine.timeoutMs } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args || [config.engine.runner, url, '--max-pages', String(maxPages)], {
            env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1', ...renderEnv() },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        const out = [];
        let size = 0;
        let errors = '';
        let stopped = '';
        const stop = (why) => { stopped = why; child.kill('SIGKILL'); };
        const timer = setTimeout(() => stop('The audit took too long and was stopped.'), timeoutMs);
        child.stdout.on('data', (chunk) => {
            size += chunk.length;
            if (size > config.engine.maxOutputBytes) stop('The audit produced too much data.');
            else out.push(chunk);
        });
        child.stderr.on('data', (chunk) => { errors = (errors + chunk).slice(-2000); });
        child.on('error', () => { clearTimeout(timer); reject(new Error('The audit engine could not start. Check SEO_PYTHON.')); });
        child.on('close', () => {
            clearTimeout(timer);
            if (stopped) return reject(new Error(stopped));
            let result;
            try {
                result = JSON.parse(Buffer.concat(out).toString('utf8'));
            } catch {
                console.error('[seo] engine failed', errors);
                return reject(new Error('The audit engine stopped without a result.'));
            }
            return result.error ? reject(new Error(result.error)) : resolve(result);
        });
    });
}

const runQuickCheck = (url) => runEngine(url, 1, { args: [config.engine.quickRunner, url], timeoutMs: config.publicCheck.timeoutMs });

module.exports = { runEngine, runQuickCheck };
