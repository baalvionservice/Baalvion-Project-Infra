'use strict';
// Suggests opening lines and captions for a campaign. A person reads and edits them before any
// video is made. Off until a key is set; prompts and keys are never logged.
const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');
const { fail } = require('../lib/core');
const video = require('../lib/video');

// Models that can hand a declined request to another model within the same call.
const CAN_FALL_BACK = /^claude-(sonnet-5-5|opus-5-5|opus-5|fable-5-[12])$/;

async function apiKey() {
  const { vaultUrl, vaultSecret, key } = config.ai;
  if (vaultUrl && vaultSecret) {
    try {
      const res = await fetch(`${vaultUrl}/api/v1/internal/integrations/controlthemarket?category=ai&provider=anthropic`, {
        headers: { 'x-internal-secret': vaultSecret, 'x-internal-service': 'controlthemarket-service' }, signal: AbortSignal.timeout(5000),
      });
      const list = res.ok ? (await res.json()).data : null;
      const entry = Array.isArray(list) && list.find((x) => x.enabled && x.secrets?.apiKey);
      if (entry) return entry.secrets.apiKey;
    } catch { /* vault unreachable: use the setting */ }
  }
  return key || null;
}
const enabled = async () => Boolean(await apiKey());

const lines = { type: 'array', items: { type: 'string' } };
const SCHEMA = { type: 'object', properties: { hooks: lines, captions: lines }, required: ['hooks', 'captions'], additionalProperties: false };
const SYSTEM = `You write the text for short paid promotion videos.
An opening line is shown on top of the video for its first seconds: at most 60 characters, plain words, no emoji, no hashtags, no quotation marks.
A caption is one or two sentences posted under the video, without hashtags.
Use only what the brief says. Do not invent prices, offers, results, numbers or endorsements, never make any claim the brand listed as not allowed, and never promise views or earnings.
Write in the language the brief asks for; if it asks for none, write in English. Make the lines clearly different from one another.`;

const clean = (list, max) => [...new Set((list ?? []).map((l) => String(l).trim()).filter((l) => l.length >= 2 && l.length <= max && video.canDraw(l)))];

async function suggest(campaign, count = 10) {
  const key = await apiKey();
  if (!key) fail(503, 'AI_OFF', 'Suggested lines are not switched on yet');
  const client = new Anthropic({ apiKey: key, authToken: null, baseURL: config.ai.baseUrl, maxRetries: 1, timeout: 90_000 });
  const fallback = CAN_FALL_BACK.test(config.ai.model);
  const brief = [
    `Title: ${campaign.title}`, `Goal: ${campaign.objective}`, `Brief: ${campaign.brief}`,
    `Claims that are not allowed: ${campaign.prohibited_claims || 'none listed'}`, `Language: ${campaign.language || 'not specified'}`,
  ].join('\n');
  let message;
  try {
    message = await client.beta.messages.create({
      model: config.ai.model,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: 'user', content: `Write ${count} opening lines and ${count} captions for this campaign.\n\n${brief}` }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    });
  } catch (err) {
    if (!(err instanceof Anthropic.APIError)) throw err;
    console.error(JSON.stringify({ level: 'error', message: `AI request failed with status ${err.status ?? 'none'}` }));
    fail(502, 'AI', err instanceof Anthropic.RateLimitError ? 'The AI service is busy. Try again shortly.' : 'The AI service could not answer. Try again.');
  }
  if (message.stop_reason === 'refusal') fail(422, 'DECLINED', 'The AI service declined this brief. Write the lines yourself or change the wording.');
  let result;
  try {
    result = JSON.parse(message.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  } catch {
    fail(502, 'AI', 'The AI answer was not complete. Try again.');
  }
  const hooks = clean(result.hooks, 90).slice(0, count);
  if (!hooks.length) fail(502, 'AI', 'The AI answer held no usable lines. Try again.');
  return { hooks, captions: clean(result.captions, 90).slice(0, count) };
}

module.exports = { enabled, suggest };
