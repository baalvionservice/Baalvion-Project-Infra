'use strict';
// ElevenLabs agent conversations over WebSocket, and its post-call webhook.
const crypto = require('node:crypto');
const WebSocket = require('ws');
const { ProviderError } = require('./errors');

// The language codes sent with a conversation. Hinglish is spoken through the Hindi setting.
const LANGUAGE = { hi: 'hi', mr: 'mr', en: 'en', hinglish: 'hi' };
const SIGNATURE_MAX_AGE_SECONDS = 30 * 60;

function createElevenLabs(config, { fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
    const { elevenlabs } = config;

    async function signedUrl() {
        let response;
        try {
            response = await fetchImpl(
                `${elevenlabs.apiBase}/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(elevenlabs.agentId)}`,
                { headers: { 'xi-api-key': elevenlabs.apiKey }, signal: AbortSignal.timeout(timeoutMs) },
            );
        } catch {
            throw new ProviderError('The voice provider did not answer.', { refused: true });
        }
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.signed_url) throw new ProviderError(`The voice provider refused a conversation (${response.status}).`, { refused: true });
        return data.signed_url;
    }

    const connect = async () => new WebSocket(await signedUrl(), { handshakeTimeout: timeoutMs, maxPayload: 4 * 1024 * 1024 });

    return { signedUrl, connect };
}

/** The first message of a conversation: our published instructions replace the agent's own. */
const initiation = ({ brief, greeting, language, variables }) => ({
    type: 'conversation_initiation_client_data',
    conversation_config_override: {
        agent: { prompt: { prompt: brief }, first_message: greeting, language: LANGUAGE[language] },
    },
    dynamic_variables: variables,
});

/** Checks "t=<seconds>,v0=<hex hmac of t.body>" over the exact bytes received. */
function verifyWebhook(rawBody, header, secret, now = new Date()) {
    if (!secret || typeof header !== 'string') return false;
    const parts = header.split(',');
    const time = parts.find((p) => p.startsWith('t='))?.slice(2);
    const given = parts.find((p) => p.startsWith('v0='));
    if (!time || !given || !/^\d+$/.test(time)) return false;
    if (Math.abs(now.getTime() / 1000 - Number(time)) > SIGNATURE_MAX_AGE_SECONDS) return false;
    const expected = `v0=${crypto.createHmac('sha256', secret).update(`${time}.`).update(rawBody).digest('hex')}`;
    return expected.length === given.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

/** The parts of a post-call report that are stored, or null for other kinds of report. */
function parseWebhook(payload) {
    if (payload?.type !== 'post_call_transcription') return null;
    const data = payload.data ?? {};
    const variables = data.conversation_initiation_client_data?.dynamic_variables ?? {};
    const transcript = (Array.isArray(data.transcript) ? data.transcript : [])
        .filter((turn) => typeof turn?.message === 'string' && turn.message.trim())
        .slice(0, 2000)
        .map((turn) => ({ speaker: turn.role === 'agent' ? 'agent' : 'caller', text: turn.message.slice(0, 4000) }));
    return {
        conversationId: String(data.conversation_id ?? ''),
        workspaceId: String(variables.workspace_id ?? ''),
        callId: String(variables.call_id ?? ''),
        transcript: transcript.length ? transcript : undefined,
        summary: typeof data.analysis?.transcript_summary === 'string' ? data.analysis.transcript_summary.slice(0, 4000) : undefined,
    };
}

module.exports = { createElevenLabs, initiation, verifyWebhook, parseWebhook };
