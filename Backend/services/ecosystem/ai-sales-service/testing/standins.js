'use strict';
// Pretend Exotel and ElevenLabs, built from their published message formats, so the call path
// can be exercised without accounts. Passing against these does not prove the real services work.
const http = require('node:http');
const { WebSocketServer } = require('ws');

const SIGNED = '/convai-socket';

async function createStandins({ port = 0, autoStream = null } = {}) {
    const seen = { placed: [], conversations: [], refuseNext: false, audioFormat: 'pcm_8000' };
    let base = '';
    const server = http.createServer((req, res) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
            const send = (status, body) => {
                res.writeHead(status, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(body));
            };
            if (req.method === 'POST' && req.url.endsWith('/Calls/connect.json')) {
                const form = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
                if (seen.refuseNext) {
                    seen.refuseNext = false;
                    return send(400, { RestException: { Status: 400, Message: 'refused by stand-in' } });
                }
                const sid = `standin-${Date.now()}-${seen.placed.length}`;
                seen.placed.push({ sid, form, authorization: req.headers.authorization });
                send(200, { Call: { Sid: sid, Status: 'queued' } });
                if (autoStream) setTimeout(() => autoStream({ sid, form }).catch(() => {}), 300);
                return undefined;
            }
            if (req.url.startsWith('/v1/convai/conversation/get-signed-url')) return send(200, { signed_url: `${base.replace('http', 'ws')}${SIGNED}` });
            return send(404, {});
        });
    });
    const sockets = new WebSocketServer({ server, path: SIGNED });
    sockets.on('connection', (ws) => {
        const talk = { received: [], audio: [], socket: ws };
        seen.conversations.push(talk);
        const send = (m) => ws.send(JSON.stringify(m));
        ws.on('message', (raw) => {
            const message = JSON.parse(raw.toString());
            talk.received.push(message);
            if (message.type === 'conversation_initiation_client_data') {
                send({ type: 'conversation_initiation_metadata', conversation_initiation_metadata_event: { conversation_id: 'c1', agent_output_audio_format: seen.audioFormat, user_input_audio_format: seen.audioFormat } });
                send({ type: 'agent_response', agent_response_event: { agent_response: message.conversation_config_override.agent.first_message, event_id: 1 } });
                send({ type: 'audio', audio_event: { audio_base_64: Buffer.alloc(5000, 1).toString('base64'), event_id: 1 } });
                send({ type: 'ping', ping_event: { event_id: 7 } });
            } else if (message.user_audio_chunk) {
                talk.audio.push(message.user_audio_chunk);
                if (talk.audio.length === 1) send({ type: 'user_transcript', user_transcription_event: { user_transcript: 'I would like an appointment.', event_id: 2 } });
            }
        });
    });
    await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    return {
        base, seen,
        close: () => new Promise((resolve) => {
            for (const c of sockets.clients) c.terminate();
            sockets.close();
            server.close(resolve);
        }),
    };
}

module.exports = { createStandins };
