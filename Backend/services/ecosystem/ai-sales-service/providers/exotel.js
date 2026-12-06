'use strict';
// Exotel "connect a number to a call flow". The flow holds a Voicebot applet that streams the
// call audio to this service. Callbacks are not signed by Exotel, so the address they are sent
// to carries our own signature.
const crypto = require('node:crypto');
const { ProviderError } = require('./errors');

const STATUS = { completed: 'completed', busy: 'busy', 'no-answer': 'no_answer', failed: 'failed', canceled: 'cancelled' };

const callbackToken = (secret, workspaceId, callId) => crypto.createHmac('sha256', secret).update(`exotel:${workspaceId}:${callId}`).digest('hex');

function sameToken(a, b) {
    const left = Buffer.from(String(a));
    const right = Buffer.from(String(b));
    return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createExotel(config, { fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
    const { exotel, publicUrl, callbackSecret } = config;

    async function placeCall({ to, workspaceId, callId }) {
        const body = new URLSearchParams({
            // In this form "From" is the person being rung.
            From: to,
            CallerId: exotel.callerId,
            Url: exotel.flowUrl,
            CallType: 'trans',
            TimeLimit: String(exotel.maxCallSeconds),
            StatusCallback: `${publicUrl}/webhooks/exotel/${workspaceId}/${callId}/${callbackToken(callbackSecret, workspaceId, callId)}`,
            StatusCallbackContentType: 'application/json',
            CustomField: callId,
        });
        body.append('StatusCallbackEvents[0]', 'terminal');
        let response;
        try {
            response = await fetchImpl(`${exotel.apiBase}/v1/Accounts/${encodeURIComponent(exotel.accountSid)}/Calls/connect.json`, {
                method: 'POST',
                headers: {
                    Authorization: `Basic ${Buffer.from(`${exotel.apiKey}:${exotel.apiToken}`).toString('base64')}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                    Accept: 'application/json',
                },
                body,
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch {
            throw new ProviderError('The phone provider did not answer, so the call may or may not have started.');
        }
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            // Client errors mean nothing was dialled. Server errors leave it unknown.
            throw new ProviderError(`The phone provider rejected the call (${response.status}).`, { refused: response.status < 500 });
        }
        const sid = data?.Call?.Sid;
        if (!sid) throw new ProviderError('The phone provider gave no call reference.');
        return { providerCallId: String(sid) };
    }

    return { placeCall };
}

/** Turns a status callback into one call report, or null when it says nothing new. */
function parseStatus(body) {
    const status = body?.EventType === 'answered' ? 'in_progress' : STATUS[String(body?.Status ?? '').toLowerCase()];
    if (!status || !body.CallSid) return null;
    const duration = Number(body.ConversationDuration);
    return {
        providerCallId: String(body.CallSid),
        status,
        eventId: `exotel-${body.CallSid}-${status}`,
        durationSeconds: Number.isInteger(duration) && duration >= 0 && body.ConversationDuration !== '' && body.ConversationDuration != null ? duration : undefined,
    };
}

module.exports = { createExotel, parseStatus, callbackToken, sameToken };
