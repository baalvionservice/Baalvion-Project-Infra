'use strict';
// Every look renders, in every shape. Needs ffmpeg.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.JWT_PUBLIC_KEY ||= 'unused';
process.env.CTM_PAYOUT_KEY ||= Buffer.alloc(32).toString('base64');
const { render, probe, STYLES, SIZES } = require('../lib/video');

test('each look makes a video of the asked shape', { timeout: 180_000 }, async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-looks-'));
  try {
    const source = path.join(work, 'source.mp4');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=30', '-t', '1', '-pix_fmt', 'yuv420p', source]);
    const shapes = Object.keys(SIZES);
    for (const [i, style] of Object.keys(STYLES).entries()) {
      const shape = shapes[i % shapes.length];
      const target = path.join(work, `${style}.mp4`);
      await render({ source, target, shape, style, hook: 'A new look, नया', caption: 'With a caption', start: 0 });
      const made = await probe(target);
      assert.deepEqual([made.width, made.height], SIZES[shape], `${style} ${shape}`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
