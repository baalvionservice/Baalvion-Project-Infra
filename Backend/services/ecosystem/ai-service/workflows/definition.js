'use strict';
// What a workflow may contain. Steps run in order; a step may use the run's inputs and the
// results of steps before it, never after.
const { badRequest } = require('../utils/errors');
const platforms = require('../social/platforms');

const MAX_STEPS = 12;
const MAX_INPUTS = 8;
const KEY = /^[a-z][a-z0-9_]{0,29}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INPUT_TYPES = ['text', 'image', 'video', 'audio'];

// What each step type leaves behind for later steps: text, media, a post, or nothing.
const PRODUCES = { generate: null, text: 'text', approval: null, save_to_library: 'media', create_post: 'post', queue_post: null };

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
            if (c.brandId && !UUID.test(c.brandId)) problems.push(`${at}: unknown brand.`);
        }
        if (s.type === 'queue_post') {
            if (have.get(c.post) !== 'post') problems.push(`${at}: pick the step that creates the post.`);
            if (!UUID.test(c.queueId || '')) problems.push(`${at}: choose a queue.`);
        }
        if (yields) have.set(`steps.${s.key}`, yields);
    }
    if (problems.length) throw badRequest('This workflow has problems.', { definition: problems });
    return { inputs, steps: steps.map((s) => ({ key: s.key, type: s.type, name: s.name || s.key, config: s.config || {} })) };
}

function render(template, context) {
    return String(template ?? '').replace(TEMPLATE_REF, (_, scope, name) => context[`${scope}.${name}`]?.text ?? '');
}

module.exports = { validate, render, MAX_STEPS };
