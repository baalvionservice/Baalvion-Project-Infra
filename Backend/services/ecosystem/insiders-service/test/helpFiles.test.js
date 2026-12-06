'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.JWT_ACCESS_SECRET = 'test-secret-for-signing-only';
const H = require('../lib/helpFiles');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'help-files-test-'));
const file = (name, bytes) => { const p = path.join(dir, name); fs.writeFileSync(p, bytes); return p; };
// A minimal zip-like body: the local-file signature in front and part names near the end.
const zip = (...parts) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64), Buffer.from(parts.join('\n'), 'latin1')]);

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('the type comes from the bytes, not the file name', () => {
    assert.equal(H.sniff(file('deck.pdf', Buffer.from('%PDF-1.7\n...'))).ext, 'pdf');
    assert.equal(H.sniff(file('deck', zip('[Content_Types].xml', 'ppt/slides/slide1.xml'))).ext, 'pptx');
    assert.equal(H.sniff(file('plan.bin', zip('word/document.xml'))).ext, 'docx');
    assert.equal(H.sniff(file('model', zip('xl/workbook.xml'))).ext, 'xlsx');
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(32)]);
    assert.equal(H.sniff(file('pitch.mp4', mp4)).ext, 'mp4');
    const mov = Buffer.concat([Buffer.from([0, 0, 0, 0x14]), Buffer.from('ftypqt  '), Buffer.alloc(32)]);
    assert.equal(H.sniff(file('pitch.mov', mov)).ext, 'mov');
    assert.equal(H.sniff(file('pitch.webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]))).ext, 'webm');
});

test('dangerous or unknown files are refused, whatever they are called', () => {
    assert.match(H.sniff(file('deck.pdf', Buffer.from('MZ\x90\x00 this is a program'))).reason, /Only PDF/);
    assert.match(H.sniff(file('deck.pptx', zip('ppt/slides/slide1.xml', 'ppt/vbaProject.bin'))).reason, /macros/);
    assert.match(H.sniff(file('old.ppt', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).reason, /Old Office/);
    assert.match(H.sniff(file('photos.zip', zip('img/1.jpg'))).reason, /not a PowerPoint/);
    assert.match(H.sniff(file('page.pdf', Buffer.from('<html><script>alert(1)</script>'))).reason, /Only PDF/);
});

test('names are made safe for display and download headers', () => {
    assert.equal(H.safeName('../../etc/passwd', 'pdf'), 'passwd.pdf');
    assert.equal(H.safeName('My "Deck" 2026.PDF', 'pdf'), 'My Deck 2026.PDF');
    assert.equal(H.safeName('pitch', 'mp4'), 'pitch.mp4');
    assert.equal(H.safeName('', 'pdf'), 'file.pdf');
});

test('upload tokens and download links only work as issued', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    assert.ok(H.validUploadToken(id, H.uploadToken(id)));
    assert.ok(!H.validUploadToken('11111111-2222-4333-8444-666666666666', H.uploadToken(id)));
    assert.ok(!H.validUploadToken(id, 'forged'));

    const now = Date.now();
    const url = new URL(H.signedLink(id, now), 'https://x.example');
    const exp = url.searchParams.get('exp'), sig = url.searchParams.get('sig');
    assert.ok(H.validLink(id, exp, sig, now));
    assert.ok(!H.validLink(id, exp, sig, now + (H.LINK_TTL_S + 5) * 1000));          // expired
    assert.ok(!H.validLink(id, String(Number(exp) + 3600), sig, now));                // stretched
    assert.ok(!H.validLink('11111111-2222-4333-8444-666666666666', exp, sig, now));   // other file
});

test('temporary paths accept only our own UUID names inside the tmp folder', () => {
    const ok = H.tmpPath('11111111-2222-4333-8444-555555555555');
    assert.ok(ok.startsWith(path.resolve(H.tmpDir()) + path.sep));
    for (const bad of ['../../etc/passwd', '..', '', 'deck.pdf', '11111111-2222-4333-8444-555555555555/../x']) {
        assert.throws(() => H.tmpPath(bad));
    }
});
