'use strict';
// Makes versions of a brand's video with ffmpeg. Versions differ in creative terms only
// (opening line, caption, look, shape, starting point); nothing is altered to get past a
// platform's duplicate or copyright checks.
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('../config');

const SIZES = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] };

// How a version looks. `ink` and `box` are the text colours, `hookAt` is where the opening line sits
// (a share of the height), `look` grades the picture, `back` is a plain frame instead of the blur.
const STYLES = {
  classic: { label: 'Classic' },
  spotlight: { label: 'Yellow label', ink: '0x111111', box: '0xF4C542' },
  clean: { label: 'White label', ink: '0x111111', box: 'white@0.94' },
  outline: { label: 'Outlined text', box: null },
  headline: { label: 'Red headline', box: '0xC81E1E', back: '0x14110F' },
  mint: { label: 'Mint label', ink: '0x07261F', box: '0x8CF0C0' },
  lower: { label: 'Lower title', hookAt: 0.73 },
  centre: { label: 'Middle title', hookAt: 0.58, box: 'black@0.5' },
  pushin: { label: 'Slow zoom in', box: null, zoom: true },
  warm: { label: 'Warm colour', look: 'colorbalance=rs=0.10:rm=0.06:bs=-0.10:bm=-0.06,eq=saturation=1.12' },
  mono: { label: 'Black and white', look: 'hue=s=0,eq=contrast=1.12' },
  framed: { label: 'Cream frame', ink: '0x111111', box: 'white', back: '0xF3EEE4' },
};

const run = (bin, args, options = {}) => new Promise((resolve, reject) => {
  execFile(bin, args, { timeout: 5 * 60_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...options }, (err, stdout, stderr) => {
    if (err) reject(new Error((stderr || err.message).trim().split('\n').slice(-3).join(' ').slice(0, 500)));
    else resolve(stdout);
  });
});

/** Reads an uploaded file. Only real MP4/MOV video is accepted; playlists and URLs are not followed. */
async function probe(file) {
  const out = await run(config.ffprobe, ['-v', 'error', '-protocol_whitelist', 'file', '-show_format', '-show_streams', '-of', 'json', file]);
  const info = JSON.parse(out);
  const video = info.streams?.find((s) => s.codec_type === 'video');
  if (!String(info.format?.format_name).split(',').includes('mp4') || !video) throw new Error('not an MP4 or MOV video');
  return { duration: Number(info.format.duration), width: video.width, height: video.height };
}

const DEVANAGARI = /\p{Script=Devanagari}/u;
// Everything outside these would come out as empty boxes.
const DRAWABLE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Devanagari}\p{Script=Common}\p{Script=Inherited}]*$/u;
const canDraw = (text) => DRAWABLE.test(text) && !/\p{Extended_Pictographic}/u.test(text);

function wrap(text, width, maxLines) {
  const lines = [''];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length > width) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines.slice(0, maxLines);
}

async function render({ source, target, shape, hook, caption, start, style = 'classic' }) {
  const [w, h] = SIZES[shape];
  const { ink = 'white', box = 'black@0.65', hookAt = 0.09, look, back, zoom } = STYLES[style];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-render-'));
  try {
    // Text goes in files, never into the filter string, so what a brand types cannot change the command.
    fs.copyFileSync(config.fontFile, path.join(work, 'font.ttf'));
    if (DEVANAGARI.test(hook + caption)) fs.copyFileSync(config.devanagariFontFile, path.join(work, 'font-hi.ttf'));
    const size = Math.round(Math.min(w, h) / 16);
    const perLine = Math.floor(w / (size * 0.56));
    const draw = (lines, prefix, y, extra) => lines.map((line, i) => {
      fs.writeFileSync(path.join(work, `${prefix}${i}.txt`), line);
      return `drawtext=fontfile=${DEVANAGARI.test(line) ? 'font-hi.ttf' : 'font.ttf'}:textfile=${prefix}${i}.txt:expansion=none:fontsize=${size}:fontcolor=${ink}`
        + (box ? `:box=1:boxcolor=${box}:boxborderw=18` : `:borderw=${Math.round(size / 11)}:bordercolor=black`)
        + `:x=(w-text_w)/2:y=${y(i, lines.length)}${extra}`;
    });
    const step = Math.round(size * 1.6);
    const text = [
      ...draw(wrap(hook, perLine, 3), 'hook', (i) => Math.round(h * hookAt) + i * step, ":enable='lt(t,3.5)'"),
      ...draw(wrap(caption, perLine, 2), 'caption', (i, n) => Math.round(h * 0.86) - (n - 1 - i) * step, ''),
    ];
    const behind = back ? `drawbox=x=0:y=0:w=iw:h=ih:color=${back}:t=fill` : 'boxblur=30:2';
    // A framed version leaves an edge around the picture.
    const inner = back ? [w, h].map((n) => Math.round((n * 0.88) / 2) * 2) : [w, h];
    const picture = [
      look,
      // Grows by 2% a second for the first four seconds, then holds.
      zoom && `scale=w='trunc(${w}*(1+0.02*min(t,4))/2)*2':h=-2:eval=frame,crop=${w}:${h}`,
      'setsar=1', ...text,
    ].filter(Boolean).join(',');
    const filter = `[0:v]split[a][b];[a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},${behind}[bg];`
      + `[b]scale=${inner[0]}:${inner[1]}:force_original_aspect_ratio=decrease[fg];`
      + `[bg][fg]overlay=(W-w)/2:(H-h)/2,${picture}[v]`;
    await run(config.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file',
      '-ss', String(start), '-i', source, '-filter_complex', filter, '-map', '[v]', '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', '30',
      '-c:a', 'aac', '-b:a', '128k', '-map_metadata', '-1', '-movflags', '+faststart', target], { cwd: work });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

module.exports = { probe, render, wrap, canDraw, SIZES, STYLES };
