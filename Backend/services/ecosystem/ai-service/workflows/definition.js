'use strict';
// What a workflow may contain. Steps run in order; a step may use the run's inputs and the
// results of steps before it, never after.
const { badRequest } = require('../utils/errors');
const platforms = require('../social/platforms');
const { ACTIONS } = require('../service/copy');

const MAX_STEPS = 12;
const MAX_INPUTS = 8;
const KEY = /^[a-z][a-z0-9_]{0,29}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INPUT_TYPES = ['text', 'image', 'video', 'audio'];

// What each step type leaves behind for later steps: text, media, a post, or nothing.
const PRODUCES = { generate: null, write: 'text', text: 'text', approval: null, save_to_library: 'media', video_clips: 'media', extract_audio: 'media', create_post: 'post', queue_post: null, publish_post: null };
const CONDITIONS = ['contains', 'not_contains', 'equals', 'empty', 'not_empty'];
const ASPECTS = ['original', '9:16', '1:1', '16:9'];

const TEMPLATE_REF = /\{\{\s*([a-z_]+)\.([a-z0-9_]+)\s*\}\}/g;

function validate(def, { models }) {
    const problems = [];
    const inputs = def?.inputs || [];
    const steps = def?.steps || [];
    if (!Array.isArray(inputs) || !Array.isArray(steps)) throw badRequest('A workflow has inputs and steps.');
    if (!steps.length) problems.push('Add at least one step.');
    if (steps.length > MAX_STEPS) problems.push(`At most ${MAX_STEPS} steps.`);
    if (inputs.length > MAX_INPUTS) problems.push(`At most ${MAX_INPUTS} inputs.`);

    const have = new Map(); // reference -> kind it yields
    for (const i of inputs) {
        if (!KEY.test(i.key || '')) problems.push(`Input keys are lower-case words: "${i.key}".`);
        else if (have.has(`input.${i.key}`)) problems.push(`Input "${i.key}" is listed twice.`);
        if (!INPUT_TYPES.includes(i.type)) problems.push(`Input "${i.key}" has an unknown type.`);
        if (!i.label) problems.push(`Input "${i.key}" needs a label.`);
        have.set(`input.${i.key}`, i.type === 'text' ? 'text' : 'media');
    }

    const keys = new Set();
    for (const [n, s] of steps.entries()) {
        const at = `Step ${n + 1}`;
        const c = s.config || {};
        if (!KEY.test(s.key || '') || keys.has(s.key)) { problems.push(`${at} needs a unique key.`); continue; }
        keys.add(s.key);
        if (!(s.type in PRODUCES)) { problems.push(`${at} has an unknown type.`); continue; }

        const text = (value, label) => {
            for (const [, scope, name] of String(value ?? '').matchAll(TEMPLATE_REF)) {
                const ref = `${scope === 'steps' ? 'steps' : scope}.${name}`;
                if (have.get(ref) !== 'text') problems.push(`${at}: ${label} uses {{${ref}}}, which is not text available at that point.`);
            }
        };
        const media = (ref, label) => {
            if (have.get(ref) !== 'media') problems.push(`${at}: ${label} must come from a file input or an earlier step that makes a file.`);
        };
        let yields = PRODUCES[s.type];

        // A condition looks at text that exists by this point. A step whose condition is false is
        // skipped, and so is any later step that needs a file or post it would have made.
        if (s.when) {
            if (have.get(s.when.ref) !== 'text') problems.push(`${at}: the condition must look at an input or an earlier step that is text.`);
            if (!CONDITIONS.includes(s.when.op)) problems.push(`${at}: unknown condition.`);
            if (!['empty', 'not_empty'].includes(s.when.op) && !String(s.when.value ?? '').trim()) problems.push(`${at}: say what the condition compares with.`);
        }

        if (s.type === 'generate') {
            if (c.model === 'auto') {
                if (!models.some((m) => m.task === c.task)) problems.push(`${at}: choose a task.`);
                if (c.mode && !['auto', 'best_quality', 'lowest_cost'].includes(c.mode)) problems.push(`${at}: unknown mode.`);
            } else if (!models.some((m) => m.id === c.model || m.family === c.model)) problems.push(`${at}: choose a model.`);
            const task = c.model === 'auto' ? c.task : models.find((m) => m.id === c.model || m.family === c.model)?.task;
            text(c.prompt, 'the prompt');
            for (const [name, ref] of Object.entries(c.media || {})) media(ref, name);
            yields = task === 'transcribe' ? 'text' : 'media';
        }
        if (s.type === 'write') {
            const spec = ACTIONS[c.action];
            if (!spec) problems.push(`${at}: choose what to write.`);
            if (!c.input) problems.push(`${at}: say what to write about.`);
            text(c.input, 'the brief');
            if (c.action === 'translate' && !c.language) problems.push(`${at}: choose a language.`);
            if (c.action === 'adapt') problems.push(`${at}: write one version per platform with a platform chosen instead.`);
            if (c.platform && !platforms.get(c.platform)) problems.push(`${at}: unknown platform "${c.platform}".`);
            if (c.brandId && !UUID.test(c.brandId)) problems.push(`${at}: unknown brand.`);
        }
        if (s.type === 'video_clips') {
            media(c.from, 'the video');
            if (!ASPECTS.includes(c.aspect || 'original')) problems.push(`${at}: unknown shape.`);
            if (!(Number.isInteger(c.count) && c.count >= 1 && c.count <= 10)) problems.push(`${at}: choose between 1 and 10 clips.`);
            if (!(c.seconds >= 1 && c.seconds <= 180)) problems.push(`${at}: a clip can be from 1 to 180 seconds.`);
        }
        if (s.type === 'extract_audio') media(c.from, 'the video');
        if (s.type === 'publish_post') {
            if (have.get(c.post) !== 'post') problems.push(`${at}: pick the step that creates the post.`);
            const delay = c.delayMinutes ?? 60;
            if (!(Number.isInteger(delay) && delay >= 1 && delay <= 43_200)) problems.push(`${at}: publish between 1 minute and 30 days later.`);
        }
        if (s.type === 'text') {
            if (!c.template) problems.push(`${at}: write the text.`);
            text(c.template, 'the text');
        }
        if (s.type === 'save_to_library') media(c.from, 'what to save');
        if (s.type === 'create_post') {
            if (!c.title) problems.push(`${at}: give the post a title.`);
            text(c.title, 'the title');
            text(c.body, 'the caption');
            for (const ref of c.media || []) media(ref, 'media');
            for (const p of c.platforms || []) if (!platforms.get(p)) problems.push(`${at}: unknown platform "${p}".`);
            for (const a of c.accounts || []) if (!UUID.test(a)) problems.push(`${at}: unknown account.`);
            if (c.brandId && !UUID.test(c.brandId)) problems.push(`${at}: unknown brand.`);
        }
        if (s.type === 'queue_post') {
            if (have.get(c.post) !== 'post') problems.push(`${at}: pick the step that creates the post.`);
            if (!UUID.test(c.queueId || '')) problems.push(`${at}: choose a queue.`);
        }
        if (yields) have.set(`steps.${s.key}`, yields);
    }
    if (problems.length) throw badRequest('This workflow has problems.', { definition: problems });
    return { inputs, steps: steps.map((s) => ({ key: s.key, type: s.type, name: s.name || s.key, config: s.config || {}, ...(s.when ? { when: { ref: s.when.ref, op: s.when.op, value: s.when.value ?? '' } } : {}) })) };
}

// Case and surrounding space are ignored: people type these.
function holds(when, context) {
    const value = String(context[when.ref]?.text ?? '').trim().toLowerCase();
    const want = String(when.value ?? '').trim().toLowerCase();
    if (when.op === 'empty') return !value;
    if (when.op === 'not_empty') return Boolean(value);
    if (when.op === 'equals') return value === want;
    if (when.op === 'contains') return value.includes(want);
    return !value.includes(want);
}

function render(template, context) {
    return String(template ?? '').replace(TEMPLATE_REF, (_, scope, name) => context[`${scope}.${name}`]?.text ?? '');
}

module.exports = { validate, render, holds, MAX_STEPS };
