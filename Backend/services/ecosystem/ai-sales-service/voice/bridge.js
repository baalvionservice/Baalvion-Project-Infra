'use strict';
// Joins one Exotel audio stream to one ElevenLabs conversation and passes sound both ways.
const { createBlocker } = require('./audio');
const { initiation } = require('../providers/elevenlabs');

const AUDIO_FORMAT = 'pcm_8000';
const FLUSH_AFTER_MS = 250;
const MAX_WAITING = 500;

/**
 * `session` supplies what to say and takes the results:
 *   open(start) -> { brief, greeting, language, variables }, answered(), failed(reason),
 *   act({ id, name, parameters }) -> { text, isError }, finished({ transcript })
 */
function bridge(phone, { elevenlabs, session, log = console }) {
    let voice = null;
    let streamSid = null;
    let context = null;
    let ready = false;
    let closed = false;
    let ignoreUpTo = 0;
    let sequence = 0;
    let chunk = 0;
    let timer = null;
    const waiting = [];
    const transcript = [];
    const acting = new Set();

    const toPhone = (message) => {
        if (phone.readyState === phone.OPEN) phone.send(JSON.stringify(message));
    };
    const toVoice = (message) => {
        if (voice && voice.readyState === voice.OPEN) voice.send(JSON.stringify(message));
    };
    const blocker = createBlocker((block) => {
        sequence += 1;
        chunk += 1;
        toPhone({
            event: 'media', sequence_number: sequence, stream_sid: streamSid,
            media: { chunk, timestamp: String((chunk - 1) * 100), payload: block.toString('base64') },
        });
    });

    async function end(failure) {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        voice?.close();
        phone.close();
        if (!context) return;
        // Something the caller agreed to is finished and recorded before the call is closed.
        await Promise.allSettled(acting);
        try {
            if (failure) await session.failed(failure);
            else await session.finished({ transcript });
        } catch (err) {
            log.error('[ai-sales] could not record the end of a call', { name: err.name, code: err.code });
        }
    }

    function act(request) {
        const work = session.act({ id: request.tool_call_id, name: request.tool_name, parameters: request.parameters })
            .catch((err) => {
                log.error('[ai-sales] an assistant action failed', { name: err.name, code: err.code });
                return { text: 'Not done. Something went wrong. Offer to have someone call back.', isError: true };
            })
            .then(({ text, isError }) => toVoice({ type: 'client_tool_result', tool_call_id: request.tool_call_id, result: text, is_error: isError }));
        acting.add(work);
        work.finally(() => acting.delete(work));
    }

    function fromVoice(raw) {
        const message = JSON.parse(raw.toString());
        if (message.type === 'conversation_initiation_metadata') {
            const formats = message.conversation_initiation_metadata_event ?? {};
            if (formats.agent_output_audio_format !== AUDIO_FORMAT || formats.user_input_audio_format !== AUDIO_FORMAT) {
                return void end(`The voice agent must be set to ${AUDIO_FORMAT} for input and output.`);
            }
            ready = true;
            for (const payload of waiting.splice(0)) toVoice({ user_audio_chunk: payload });
        } else if (message.type === 'audio') {
            if (message.audio_event.event_id <= ignoreUpTo) return;
            clearTimeout(timer);
            blocker.push(Buffer.from(message.audio_event.audio_base_64, 'base64'));
            timer = setTimeout(() => blocker.flush(), FLUSH_AFTER_MS);
        } else if (message.type === 'interruption') {
            // The caller spoke over the agent: drop everything not yet played.
            ignoreUpTo = message.interruption_event.event_id;
            clearTimeout(timer);
            blocker.clear();
            toPhone({ event: 'clear', stream_sid: streamSid });
        } else if (message.type === 'client_tool_call') {
            act(message.client_tool_call);
        } else if (message.type === 'ping') {
            toVoice({ type: 'pong', event_id: message.ping_event.event_id });
        } else if (message.type === 'user_transcript') {
            transcript.push({ speaker: 'caller', text: message.user_transcription_event.user_transcript });
        } else if (message.type === 'agent_response') {
            transcript.push({ speaker: 'agent', text: message.agent_response_event.agent_response });
        }
    }

    async function start(message) {
        streamSid = message.stream_sid;
        context = await session.open(message.start);
        if (!context) return void end();
        if (closed) return;
        voice = await elevenlabs.connect();
        if (closed) return void voice.close();
        voice.on('open', () => {
            toVoice(initiation(context));
            session.answered().catch((err) => log.error('[ai-sales] could not mark a call answered', { name: err.name }));
        });
        voice.on('message', (raw) => {
            try {
                fromVoice(raw);
            } catch (err) {
                log.error('[ai-sales] unreadable message from the voice provider', { name: err.name });
            }
        });
        voice.on('error', () => void end('The connection to the voice provider failed.'));
        voice.on('close', () => void end(ready ? null : 'The voice provider closed before the conversation began.'));
    }

    phone.on('message', (raw) => {
        let message;
        try {
            message = JSON.parse(raw.toString());
        } catch {
            return;
        }
        if (message.event === 'start' && !streamSid) {
            start(message).catch((err) => {
                log.error('[ai-sales] could not start a conversation', { name: err.name, code: err.code });
                void end(err.name === 'ProviderError' ? err.message : 'The conversation could not be started.');
            });
        } else if (message.event === 'media' && typeof message.media?.payload === 'string') {
            if (ready) toVoice({ user_audio_chunk: message.media.payload });
            else if (waiting.length < MAX_WAITING) waiting.push(message.media.payload);
        } else if (message.event === 'stop') {
            void end();
        }
    });
    phone.on('close', () => void end());
    phone.on('error', () => void end());
}

module.exports = { bridge };
