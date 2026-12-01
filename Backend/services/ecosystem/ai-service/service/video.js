'use strict';
// Cutting clips and extracting sound with our own ffmpeg. Customer files are only ever read as the
// container they were recognised as, with network protocols switched off, so a crafted file cannot
// make ffmpeg fetch anything.
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const db = require('../db/pool');
const storage = require('./storage');
const files = require('./files');
const content = require('./content');
const workspaces = require('./workspaces');
const { badRequest, notFound, AppError } = require('../utils/errors');

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
const MAX_CLIPS = 10;
const MAX_CLIP_SEC = 180;
const MAX_SOURCE_SEC = 60 * 60;
const MAX_ACTIVE = 3;
const TIMEOUT_MS = 5 * 60_000;
const ASPECTS = ['original', '9:16', '1:1', '16:9'];
const DEMUXER = { 'video/mp4': 'mov', 'video/quicktime': 'mov', 'video/webm': 'matroska' };
const SIZE = { '9:16': [720, 1280], '1:1': [1080, 1080], '16:9': [1280, 720] };

const run = (cmd, args) => new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (!err) return resolve(stdout);
        if (err.code === 'ENOENT') return reject(new AppError('VIDEO_TOOLS_MISSING', 'Video editing is not available on this server yet.', 503));
        return reject(new Error(`${path.basename(cmd)} failed: ${String(stderr).trim().split('\n').slice(-3).join(' ').slice(0, 400)}`));
    });
});

const inputArgs = (type) => ['-protocol_whitelist', 'file', '-f', DEMUXER[type]];

async function probe(file, type) {
    const out = await run(FFPROBE, ['-v', 'error', ...inputArgs(type), '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file]);
    const info = JSON.parse(out);
    return { seconds: Number(info.format?.duration) || 0, hasVideo: info.streams?.some((s) => s.codec_type === 'video'), hasAudio: info.streams?.some((s) => s.codec_type === 'audio') };
}

// The clips asked for: given times, or `count` pieces of `seconds` spread evenly over the video.
function plan(spec, duration) {
    const list = spec.clips?.length
        ? spec.clips
        : Array.from({ length: spec.count }, (_, i) => {
            const length = Math.min(spec.seconds, duration);
            const start = spec.count === 1 ? 0 : (Math.max(0, duration - length) * i) / (spec.count - 1);
            return { start, end: start + length };
        });
    return list.map((c) => {
        const start = Math.round(c.start * 1000) / 1000;
        const end = Math.round(Math.min(c.end, duration) * 1000) / 1000;
        if (!(end > start)) throw new AppError('BAD_CLIP', `A clip starts at ${start}s, after the video ends (${duration.toFixed(1)}s).`, 400);
        return { start, end };
    });
}

function checkSpec(kind, spec = {}) {
    if (kind === 'audio') return {};
    const aspect = spec.aspect || 'original';
    if (!ASPECTS.includes(aspect)) throw badRequest(`Shape must be one of ${ASPECTS.join(', ')}.`);
    if (spec.clips?.length) {
        if (spec.clips.length > MAX_CLIPS) throw badRequest(`At most ${MAX_CLIPS} clips at a time.`);
        for (const c of spec.clips) {
            if (!(Number.isFinite(c.start) && Number.isFinite(c.end) && c.start >= 0 && c.end > c.start)) throw badRequest('Each clip needs a start and a later end, in seconds.');
            if (c.end - c.start > MAX_CLIP_SEC) throw badRequest(`A clip can be at most ${MAX_CLIP_SEC} seconds.`);
        }
        return { aspect, clips: spec.clips.map(({ start, end }) => ({ start, end })) };
    }
    const count = Number(spec.count);
    const seconds = Number(spec.seconds);
    if (!(Number.isInteger(count) && count >= 1 && count <= MAX_CLIPS)) throw badRequest(`Choose between 1 and ${MAX_CLIPS} clips.`);
    if (!(seconds >= 1 && seconds <= MAX_CLIP_SEC)) throw badRequest(`A clip can be from 1 to ${MAX_CLIP_SEC} seconds.`);
    return { aspect, count, seconds };
}

async function enqueue(client, w, userId, sourceId, kind, spec) {
    const source = await content.fileRow(w, userId, sourceId);
    if (source.kind !== 'video') throw badRequest('Choose a video file.');
    const clean = checkSpec(kind, spec);
    const { rows: [{ n }] } = await client.query("SELECT COUNT(*)::int AS n FROM media_tasks WHERE user_id = $1 AND status IN ('queued', 'running')", [userId]);
    if (n >= MAX_ACTIVE) throw new AppError('TOO_MANY_TASKS', 'Wait for your other video jobs to finish.', 429);
    const { rows: [task] } = await client.query(
        'INSERT INTO media_tasks (organization_id, user_id, source_id, kind, spec) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [w.id, userId, sourceId, kind, JSON.stringify(clean)],
    );
    return task;
}

const present = (t) => ({ id: t.id, kind: t.kind, status: t.status, sourceId: t.source_id, files: t.result, error: t.error, createdAt: t.created_at });

async function create(userId, ws, sourceId, kind, spec) {
    const w = await workspaces.access(userId, ws, 'write');
    return present(await enqueue(db, w, userId, sourceId, kind, spec));
}

async function get(userId, ws, taskId) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows: [t] } = await db.query('SELECT * FROM media_tasks WHERE id = $1 AND organization_id = $2', [taskId, w.id]);
    if (!t) throw notFound('Not found.');
    return present(t);
}

// Puts a finished file into the library through the same checks and allowances as an upload.
async function keep(w, task, dir, file, name) {
    const hash = crypto.createHash('sha256');
    let size = 0;
    for await (const chunk of createReadStream(file)) { hash.update(chunk); size += chunk.length; }
    // store() removes the directory it is given, so each file gets its own.
    const own = await fs.mkdtemp(path.join(dir, 'keep-'));
    const moved = path.join(own, path.basename(file));
    await fs.rename(file, moved);
    const saved = await files.store(task.user_id, { dir: own, file: moved, size, sha256: hash.digest('hex') }, {
        name, source: 'generated', extra: { workspace_id: w.kind === 'personal' ? null : w.id },
    });
    return { id: saved.id, kind: saved.kind, name: saved.name };
}

async function process_(task) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-video-'));
    try {
        const w = await workspaces.access(task.user_id, task.organization_id, 'write');
        const source = await content.fileRow(w, task.user_id, task.source_id);
        const input = path.join(dir, 'source');
        await fs.writeFile(input, await storage.read(source.storage_key));
        const info = await probe(input, source.content_type);
        if (!info.seconds || info.seconds > MAX_SOURCE_SEC) throw new AppError('BAD_VIDEO', 'That video could not be read, or is longer than an hour.', 400);
        const base = (source.title || source.original_name || 'video').replace(/\.[a-z0-9]+$/i, '').slice(0, 60);
        const made = [];
        if (task.kind === 'audio') {
            if (!info.hasAudio) throw new AppError('NO_AUDIO', 'That video has no sound.', 400);
            const out = path.join(dir, 'sound.mp3');
            await run(FFMPEG, ['-v', 'error', '-y', ...inputArgs(source.content_type), '-i', input, '-vn', '-acodec', 'libmp3lame', '-b:a', '96k', out]);
            made.push(await keep(w, task, dir, out, `${base} sound.mp3`));
        } else {
            if (!info.hasVideo) throw new AppError('BAD_VIDEO', 'That file has no picture.', 400);
            const size = SIZE[task.spec.aspect];
            // Fill the new shape and cut off what does not fit.
            const filter = size ? `scale=${size[0]}:${size[1]}:force_original_aspect_ratio=increase,crop=${size[0]}:${size[1]}` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
            for (const [i, clip] of plan(task.spec, info.seconds).entries()) {
                const out = path.join(dir, `clip-${i + 1}.mp4`);
                await run(FFMPEG, ['-v', 'error', '-y', '-ss', String(clip.start), '-t', String(clip.end - clip.start), ...inputArgs(source.content_type), '-i', input,
                    '-vf', filter, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-map_metadata', '-1', out]);
                made.push(await keep(w, task, dir, out, `${base} clip ${i + 1}.mp4`));
            }
        }
        await db.query("UPDATE media_tasks SET status = 'succeeded', result = $2, finished_at = now(), locked_until = NULL WHERE id = $1", [task.id, JSON.stringify(made)]);
    } catch (err) {
        const known = err instanceof AppError;
        if (!known) console.error(`[ai-worker] media task=${task.id}`, err.message);
        await db.query("UPDATE media_tasks SET status = 'failed', error = $2, finished_at = now(), locked_until = NULL WHERE id = $1",
            [task.id, known ? err.message : 'That video could not be processed.']);
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
}

async function runOnce() {
    // A task whose worker died is tried once more, then given up.
    await db.query("UPDATE media_tasks SET status = 'failed', error = 'This stopped unexpectedly. Please try again.', finished_at = now() WHERE status = 'running' AND locked_until < now() AND attempts >= 2");
    const { rows: [task] } = await db.query(
        `UPDATE media_tasks SET status = 'running', attempts = attempts + 1, locked_until = now() + interval '40 minutes'
         WHERE id = (SELECT id FROM media_tasks WHERE status = 'queued' OR (status = 'running' AND locked_until < now()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING *`,
    );
    if (!task) return 0;
    await process_(task);
    return 1;
}

module.exports = { create, get, enqueue, runOnce, probe, plan, checkSpec, ASPECTS, MAX_CLIPS, MAX_CLIP_SEC };
