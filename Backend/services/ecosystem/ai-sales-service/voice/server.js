'use strict';
// The WebSocket address Exotel streams call audio to.
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const { readVoiceConfig } = require('../config/voice');
const { createElevenLabs } = require('../providers/elevenlabs');
const voice = require('../service/voice');
const { bridge } = require('./bridge');

const PATH = '/voice/stream';

const digest = (value) => crypto.createHash('sha256').update(value).digest();

function authorised(header, { streamUser, streamPassword }) {
    const expected = `Basic ${Buffer.from(`${streamUser}:${streamPassword}`).toString('base64')}`;
    return crypto.timingSafeEqual(digest(String(header ?? '')), digest(expected));
}

function attachVoice(server, { log = console } = {}) {
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
    server.on('upgrade', (request, socket, head) => {
        socket.on('error', () => socket.destroy());
        const refuse = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
        if (new URL(request.url, 'http://local').pathname !== PATH) return refuse('404 Not Found');
        const config = readVoiceConfig();
        if (!config.ready) return refuse('503 Service Unavailable');
        if (!authorised(request.headers.authorization, config.exotel)) return refuse('401 Unauthorized');
        return sockets.handleUpgrade(request, socket, head, (phone) => {
            let session;
            bridge(phone, {
                elevenlabs: createElevenLabs(config),
                log,
                session: {
                    async open(start) {
                        session = await voice.openStream(start);
                        return session?.context ?? null;
                    },
                    answered: () => session.answered(),
                    act: (request) => session.act(request),
                    failed: (reason) => session.failed(reason),
                    finished: (result) => session.finished(result),
                },
            });
        });
    });
    return {
        close() {
            for (const client of sockets.clients) client.close(1001);
            sockets.close();
        },
    };
}

module.exports = { attachVoice, PATH };
