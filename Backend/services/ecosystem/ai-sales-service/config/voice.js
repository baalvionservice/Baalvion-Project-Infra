'use strict';
// Voice calling is off unless switched on, and until released to everyone it rings only the
// numbers listed for testing.

const list = (value) => (value || '').split(',').map((s) => s.trim()).filter(Boolean);

const REQUIRED = [
    'EXOTEL_ACCOUNT_SID', 'EXOTEL_API_KEY', 'EXOTEL_API_TOKEN', 'EXOTEL_CALLER_ID', 'EXOTEL_FLOW_URL',
    'EXOTEL_STREAM_USER', 'EXOTEL_STREAM_PASSWORD', 'ELEVENLABS_API_KEY', 'ELEVENLABS_AGENT_ID',
    'ELEVENLABS_WEBHOOK_SECRET', 'VOICE_PUBLIC_URL', 'VOICE_CALLBACK_SECRET',
];

function readVoiceConfig(env = process.env) {
    const enabled = env.VOICE_CALLS_ENABLED === 'true';
    const missing = REQUIRED.filter((name) => !env[name]);
    return {
        enabled,
        missing,
        ready: enabled && missing.length === 0,
        released: env.VOICE_RELEASED === 'true',
        testNumbers: list(env.VOICE_TEST_NUMBERS),
        publicUrl: (env.VOICE_PUBLIC_URL || '').replace(/\/+$/, ''),
        callbackSecret: env.VOICE_CALLBACK_SECRET || '',
        exotel: {
            accountSid: env.EXOTEL_ACCOUNT_SID,
            apiKey: env.EXOTEL_API_KEY,
            apiToken: env.EXOTEL_API_TOKEN,
            apiBase: env.EXOTEL_API_BASE || 'https://api.in.exotel.com',
            callerId: env.EXOTEL_CALLER_ID,
            flowUrl: env.EXOTEL_FLOW_URL,
            streamUser: env.EXOTEL_STREAM_USER,
            streamPassword: env.EXOTEL_STREAM_PASSWORD,
            maxCallSeconds: Number(env.VOICE_MAX_CALL_SECONDS || 600),
        },
        elevenlabs: {
            apiKey: env.ELEVENLABS_API_KEY,
            agentId: env.ELEVENLABS_AGENT_ID,
            apiBase: env.ELEVENLABS_API_BASE || 'https://api.elevenlabs.io',
            webhookSecret: env.ELEVENLABS_WEBHOOK_SECRET,
        },
    };
}

module.exports = { readVoiceConfig, REQUIRED };
