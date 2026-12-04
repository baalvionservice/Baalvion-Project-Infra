'use strict';
const crypto = require('node:crypto');
const { createBlocker } = require('../../voice/audio');
const { verifyWebhook, parseWebhook, initiation } = require('../../providers/elevenlabs');
const { parseStatus, createExotel } = require('../../providers/exotel');
const { readVoiceConfig, REQUIRED } = require('../../config/voice');

const all = Object.fromEntries(REQUIRED.map((name) => [name, 'x']));

describe('switching voice on', () => {
    test('needs the switch and every setting, and starts limited to test numbers', () => {
        expect(readVoiceConfig(all).ready).toBe(false);
        expect(readVoiceConfig({ VOICE_CALLS_ENABLED: 'true' }).missing).toEqual(REQUIRED);
        expect(readVoiceConfig({ ...all, VOICE_CALLS_ENABLED: 'true' })).toMatchObject({ ready: true, released: false, testNumbers: [] });
    });
});

describe('audio blocks', () => {
    test('are whole multiples of 3,200 bytes and keep the order', () => {
        const sent = [];
        const blocker = createBlocker((b) => sent.push(Buffer.from(b)));
        blocker.push(Buffer.alloc(3000, 1));
        expect(sent).toHaveLength(0);
        blocker.push(Buffer.alloc(4000, 2));
        blocker.flush();
        expect(sent.map((b) => b.length)).toEqual([6400, 3200]);
        expect(sent[0][2999]).toBe(1);
        expect(sent[0][3000]).toBe(2);
        expect(sent[1][599]).toBe(2);
        expect(sent[1][600]).toBe(0);
    });

    test('never exceed the provider limit, and can be dropped', () => {
        const sent = [];
        const blocker = createBlocker((b) => sent.push(b.length));
        blocker.push(Buffer.alloc(250_000));
        expect(Math.max(...sent)).toBeLessThanOrEqual(100_000);
        blocker.clear();
        blocker.flush();
        expect(sent.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(250_000);
    });
});

describe('ElevenLabs reports', () => {
    const body = Buffer.from('{"type":"post_call_transcription"}');
    const now = new Date('2026-12-09T06:00:00Z');
    const sign = (secret, at = now) => {
        const t = Math.floor(at.getTime() / 1000);
        return `t=${t},v0=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
    };

    test('are accepted only with a fresh signature over the exact bytes', () => {
        expect(verifyWebhook(body, sign('s'), 's', now)).toBe(true);
        expect(verifyWebhook(body, sign('other'), 's', now)).toBe(false);
        expect(verifyWebhook(Buffer.from('{}'), sign('s'), 's', now)).toBe(false);
        expect(verifyWebhook(body, sign('s', new Date(now.getTime() - 31 * 60_000)), 's', now)).toBe(false);
        expect(verifyWebhook(body, undefined, 's', now)).toBe(false);
        expect(verifyWebhook(body, sign(''), '', now)).toBe(false);
    });

    test('keep who said what, and the summary', () => {
        const report = parseWebhook({
            type: 'post_call_transcription',
            data: {
                conversation_id: 'c', analysis: { transcript_summary: 'Asked for a visit.' },
                transcript: [{ role: 'agent', message: 'Hello' }, { role: 'user', message: 'Hi' }, { role: 'agent', message: null }],
                conversation_initiation_client_data: { dynamic_variables: { workspace_id: 'w', call_id: 'k' } },
            },
        });
        expect(report).toMatchObject({ callId: 'k', summary: 'Asked for a visit.', transcript: [{ speaker: 'agent', text: 'Hello' }, { speaker: 'caller', text: 'Hi' }] });
        expect(parseWebhook({ type: 'post_call_audio' })).toBeNull();
    });

    test('Hinglish conversations use the Hindi setting', () => {
        expect(initiation({ brief: 'b', greeting: 'g', language: 'hinglish', variables: {} }).conversation_config_override.agent.language).toBe('hi');
    });
});

describe('Exotel', () => {
    test('status reports map to call states, without inventing a duration', () => {
        expect(parseStatus({ CallSid: 'a', Status: 'no-answer' })).toMatchObject({ status: 'no_answer', durationSeconds: undefined });
        expect(parseStatus({ CallSid: 'a', Status: 'completed', ConversationDuration: '42' }).durationSeconds).toBe(42);
        expect(parseStatus({ CallSid: 'a', Status: 'queued' })).toBeNull();
        expect(parseStatus({ Status: 'completed' })).toBeNull();
    });

    test('a server error leaves it unknown whether the phone rang', async () => {
        const config = readVoiceConfig({ ...all, VOICE_CALLS_ENABLED: 'true' });
        const answer = (status) => createExotel(config, { fetchImpl: async () => new Response('{}', { status }) })
            .placeCall({ to: '+919800000000', workspaceId: 'w', callId: 'c' });
        await expect(answer(400)).rejects.toMatchObject({ refused: true });
        await expect(answer(503)).rejects.toMatchObject({ refused: false });
        await expect(answer(200)).rejects.toMatchObject({ refused: false });
    });
});
