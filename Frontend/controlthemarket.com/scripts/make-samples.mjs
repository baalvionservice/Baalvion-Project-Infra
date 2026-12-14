// Makes the clips, pictures and the explainer film on the home page. The demo products are drawn and
// animated here (they are not real brands); the UGC set starts from public/samples/ugc/source.mp4.
// Every version is made by the service's own version maker.
// Usage: node scripts/make-samples.mjs      (needs ffmpeg and a Playwright browser)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const site = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(site, '../..');
const service = path.join(repo, 'Backend/services/ecosystem/controlthemarket-service');
process.env.JWT_PUBLIC_KEY ||= 'unused';
process.env.CTM_PAYOUT_KEY ||= Buffer.alloc(32).toString('base64');
const { render } = createRequire(path.join(service, 'index.js'))('./lib/video.js');
const { chromium } = createRequire(path.join(repo, 'package.json'))('@playwright/test');

const out = path.join(site, 'public');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-samples-'));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

const frame = (bg, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" font-family="Arial">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
<rect width="1080" height="1920" fill="url(#bg)"/>${body}</svg>`;

const SCENES = {
  product: {
    art: frame(['#0e5e46', '#07261f'], `
      <circle class="pulse" cx="540" cy="960" r="470" fill="#f4c542" opacity=".16"/>
      ${[[170, 1500, 26], [260, 1750, 15], [830, 1620, 32], [910, 1420, 18], [150, 900, 14], [930, 820, 24], [760, 1800, 20], [330, 1620, 12]].map(([x, y, r], i) => `<circle class="rise" style="animation-delay:-${i * 0.37}s" cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#bff5dc" stroke-width="5"/>`).join('')}
      <ellipse cx="540" cy="1500" rx="330" ry="46" fill="#000" opacity=".35"/>
      <g class="bob">
      <rect x="455" y="420" width="170" height="90" rx="22" fill="#f4c542"/>
      <path d="M470 505h140v80c0 50 110 90 110 200v650a70 70 0 0 1-70 70H430a70 70 0 0 1-70-70V785c0-110 110-150 110-200z" fill="#e9fff4"/>
      <rect x="360" y="900" width="360" height="380" fill="#19a974"/>
      <text x="540" y="1050" text-anchor="middle" font-size="96" font-weight="bold" fill="#fff">LIMA</text>
      <text x="540" y="1130" text-anchor="middle" font-size="46" fill="#dcfff0">lime soda</text>
      <circle cx="540" cy="1205" r="44" fill="#d7f55a"/><path d="M540 1161v88M496 1205h88M509 1174l62 62M571 1174l-62 62" stroke="#19a974" stroke-width="7"/>
      <rect x="392" y="780" width="34" height="680" rx="17" fill="#fff" opacity=".6"/>
      </g>`),
    versions: [
      ['spotlight', 'Wait, you have not tried this yet?', 'Lima lime soda'],
      ['clean', 'The drink on my desk all week', 'Demo product'],
      ['outline', 'Fresh lime, no fuss', 'Lima'],
      ['headline', 'POV: it is 3 pm and you need a lift', 'Cold and fizzy'],
      ['mint', 'Rating my new fridge find', 'Lima lime soda'],
      ['framed', 'आज कुछ नया पीते हैं', 'Lima'],
    ],
  },
  app: {
    art: frame(['#3b2a8f', '#150f3a'], `
      <ellipse cx="540" cy="1610" rx="300" ry="40" fill="#000" opacity=".35"/>
      <rect x="270" y="380" width="540" height="1180" rx="84" fill="#0b0b12" stroke="#7d6cf0" stroke-width="8"/>
      <rect x="298" y="410" width="484" height="1120" rx="60" fill="#f6f5ff"/>
      <text x="340" y="540" font-size="52" font-weight="bold" fill="#1b1640">Today</text>
      ${[['Drink water', '#19a974'], ['Walk 20 minutes', '#f4a62a'], ['Read 10 pages', '#e4557f'], ['Sleep by 11', '#5468ff']].map(([t, c], i) => `
      <g class="slide" style="animation-delay:${i * 0.3}s"><rect x="336" y="${600 + i * 190}" width="408" height="160" rx="30" fill="#fff"/>
      <circle cx="406" cy="${680 + i * 190}" r="34" fill="${c}"/><path class="tick" style="animation-delay:${0.7 + i * 0.45}s" pathLength="1" d="M390 ${680 + i * 190}l12 13 22-24" stroke="#fff" stroke-width="9" fill="none"/>
      <text x="462" y="${693 + i * 190}" font-size="34" fill="#1b1640">${t}</text></g>`).join('')}
      <rect x="336" y="1390" width="408" height="90" rx="45" fill="#5b45e0"/><text x="540" y="1448" text-anchor="middle" font-size="36" font-weight="bold" fill="#fff">Tickday</text>`),
    versions: [
      ['clean', 'I kept a habit for a whole week', 'Tickday habit app'],
      ['spotlight', 'The only list I actually finish', 'Demo app'],
      ['mint', 'Small ticks, better days', 'Tickday'],
      ['pushin', 'Stop making 30 item to-do lists', 'Try four habits'],
      ['framed', 'My morning, on one screen', 'Tickday'],
      ['headline', 'हर दिन एक छोटा कदम', 'Tickday'],
    ],
  },
  podcast: {
    art: frame(['#7a2f16', '#24100a'], `
      <circle class="pulse" cx="540" cy="900" r="430" fill="#ff9d5c" opacity=".14"/>
      <path d="M260 930c0-380 560-380 560 0" stroke="#ffd9bd" stroke-width="46" fill="none"/>
      <rect x="208" y="880" width="130" height="250" rx="60" fill="#ffd9bd"/><rect x="742" y="880" width="130" height="250" rx="60" fill="#ffd9bd"/>
      <rect x="420" y="720" width="240" height="470" rx="120" fill="#e9e4e0"/>
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="450" y="${800 + i * 62}" width="180" height="20" rx="10" fill="#8a7b73"/>`).join('')}
      <path d="M375 1040c0 250 330 250 330 0M540 1230v150M430 1390h220" stroke="#e9e4e0" stroke-width="28" fill="none"/>
      ${[60, 130, 90, 200, 120, 250, 160, 100, 220, 80, 150, 70].map((h, i) => `<rect class="wave" style="animation-delay:-${(i * 0.23) % 1.5}s" x="${200 + i * 58}" y="${1600 - h / 2}" width="30" height="${h}" rx="15" fill="#ff9d5c"/>`).join('')}
      <text x="540" y="520" text-anchor="middle" font-size="70" font-weight="bold" fill="#fff">Side Street Talks</text>`),
    versions: [
      ['headline', 'The advice nobody gave me at 22', 'Side Street Talks'],
      ['lower', 'This one minute changed my plan', 'Demo show'],
      ['outline', 'On starting small', 'Side Street Talks'],
      ['spotlight', 'Hot take: busy is not the same as useful', 'Full episode on our page'],
      ['clean', 'Would you quit for this?', 'Side Street Talks'],
      ['mono', 'यह बात पहले पता होती', 'Side Street Talks'],
    ],
  },
};

const UGC = [['outline', 'Wait for this shade', 'Amarisé lipstick concept'], ['mint', 'New in my bag', 'Amarisé Maison Avenue'], ['spotlight', 'Black case, gold band', 'Amarisé concept'], ['clean', 'A first look', 'Amarisé Maison Avenue'], ['warm', 'Get ready with me', 'Amarisé lipstick concept'], ['centre', 'Would you wear this?', 'Amarisé Maison Avenue']];
const SECONDS_EACH = 3;
const FPS = 24;
// The drawn scenes move with CSS animations that are stepped frame by frame, so each run gives the same clip.
const MOTION = `<style>
.bob,.rise,.slide,.wave,.pulse{transform-box:fill-box;transform-origin:center}
.bob{animation:bob 3s ease-in-out infinite}.pulse{animation:pulse 3s ease-in-out infinite}
.rise{animation:rise 3s linear infinite}.wave{animation:wave .75s ease-in-out infinite alternate}
.slide{animation:in .5s cubic-bezier(.2,.8,.2,1) both}
.tick{stroke-dasharray:1;animation:draw .35s ease-out both}
@keyframes bob{50%{transform:translateY(-55px) rotate(3deg)}}
@keyframes pulse{50%{transform:scale(1.12)}}
@keyframes rise{from{transform:translateY(160px);opacity:0}25%{opacity:.9}to{transform:translateY(-520px);opacity:0}}
@keyframes wave{from{transform:scaleY(.25)}to{transform:scaleY(1.15)}}
@keyframes in{from{transform:translateX(120px);opacity:0}}
@keyframes draw{from{stroke-dashoffset:1}}
</style>`;

/** One version of a source: a small silent clip for the card, and its still for before it plays. */
async function version(source, dir, i, [style, hook, caption]) {
  const full = path.join(work, 'full.mp4');
  await render({ source, target: full, shape: '9:16', hook, caption, start: 0, style });
  ffmpeg('-i', full, '-t', String(SECONDS_EACH), '-an', '-vf', 'scale=360:-2', '-r', String(FPS), '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, `v${i + 1}.mp4`));
  ffmpeg('-ss', '1.8', '-i', full, '-frames:v', '1', '-vf', 'scale=360:-2', '-quality', '80', path.join(dir, `v${i + 1}.webp`));
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });

for (const [name, scene] of Object.entries(SCENES)) {
  const dir = path.join(out, 'samples', name);
  fs.mkdirSync(dir, { recursive: true });
  await page.setContent(`<body style="margin:0">${MOTION}${scene.art}</body>`);
  const frames = path.join(work, name);
  fs.mkdirSync(frames);
  for (let f = 0; f < SECONDS_EACH * FPS; f += 1) {
    await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), (f * 1000) / FPS);
    await page.screenshot({ path: path.join(frames, `${String(f).padStart(3, '0')}.png`) });
  }
  const source = path.join(work, `${name}.mp4`);
  ffmpeg('-framerate', String(FPS), '-i', path.join(frames, '%03d.png'), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', source);
  ffmpeg('-i', source, '-vf', 'scale=360:-2', '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, 'source.mp4'));
  ffmpeg('-ss', '2.5', '-i', source, '-frames:v', '1', '-vf', 'scale=480:-2', '-quality', '82', path.join(dir, 'source.webp'));
  for (const [i, v] of scene.versions.entries()) await version(source, dir, i, v);
  console.log(`${name}: source and ${scene.versions.length} versions`);
}
const ugc = path.join(out, 'samples/ugc');
for (const [i, v] of UGC.entries()) await version(path.join(ugc, 'source.mp4'), ugc, i, v);
console.log(`ugc: ${UGC.length} versions`);

// The explainer film: four short scenes, recorded from a page that uses the pictures above.
const uri = (file) => `data:image/webp;base64,${fs.readFileSync(path.join(out, 'samples', file)).toString('base64')}`;
const img = (file, style = '') => `<img src="${uri(file)}" style="${style}">`;
const SECONDS = 6;
const scene = (i, title, text, art) => `<section style="animation-delay:${i * SECONDS}s"><b>${i + 1} of 4</b><h1>${title}</h1><p>${text}</p><div class="art">${art}</div></section>`;
const film = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1280px;height:720px;overflow:hidden;background:#fff;color:#0b0f0d;font-family:"Segoe UI",Arial,sans-serif}
section{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:44px;opacity:0;animation:show ${SECONDS}s forwards}
b{color:#087a3f;font-size:22px}h1{font-size:52px;margin:6px 0;letter-spacing:-.02em}p{font-size:25px;margin:0;color:#4b5751}
.art{flex:1;display:flex;align-items:center;justify-content:center;gap:22px;width:100%}
.art>*{animation:rise .7s both;animation-delay:inherit}
img{height:390px;border-radius:18px;box-shadow:0 18px 40px #0003}
.card{border:2px solid #e3e8e5;border-radius:18px;padding:26px 30px;font-size:26px;font-weight:700;background:#f7faf8;width:210px}
.card span{display:block;font-weight:400;font-size:19px;color:#4b5751;margin-top:8px}
@keyframes show{0%{opacity:0}6%,94%{opacity:1}100%{opacity:0}}
@keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
</style>
${scene(0, 'Upload one video', 'Set your brief, your dates and your budget.', img('product/source.webp'))}
${scene(1, 'Get many versions', 'A new opening line, look and shape for each. You approve them.', [1, 2, 3, 4, 5].map((n) => img(`product/v${n}.webp`, 'height:auto;width:200px')).join(''))}
${scene(2, 'Creators post them', 'From accounts they own, marked as paid promotion.', ['YouTube', 'Instagram', 'Facebook', 'TikTok'].map((p) => `<div class="card">${p}<span>creator accounts</span></div>`).join(''))}
${scene(3, 'Pay for checked views', 'Our team checks each count. Rewards never pass your budget.', ['Submitted', 'Checked', 'Rewarded'].map((t, i) => `<div class="card">${t}<span>${['views, with proof', 'by our team', 'under published rules'][i]}</span></div>`).join(''))}
<script>
// Each scene's art starts when its scene does.
document.querySelectorAll('section').forEach((s, i) => s.querySelectorAll('.art>*').forEach((el, j) => { el.style.animationDelay = (i * ${SECONDS} + .3 + j * .15) + 's'; }));
</script>`;

fs.mkdirSync(path.join(out, 'video'), { recursive: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: work, size: { width: 1280, height: 720 } } });
const recorder = await context.newPage();
await recorder.setContent(film, { waitUntil: 'load' });
await recorder.waitForTimeout(4 * SECONDS * 1000);
const recording = await recorder.video().path();
await context.close();
await browser.close();
const mp4 = path.join(out, 'video/how-it-works.mp4');
ffmpeg('-i', recording, '-t', String(4 * SECONDS), '-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4);
ffmpeg('-ss', '9', '-i', mp4, '-frames:v', '1', '-quality', '84', path.join(out, 'video/how-it-works.webp'));
fs.rmSync(work, { recursive: true, force: true });
console.log('explainer film made');
