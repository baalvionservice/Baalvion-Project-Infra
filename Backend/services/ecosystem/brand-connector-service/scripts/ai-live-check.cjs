// Run this once an Anthropic API key is available. It makes ONE tiny real call and prints what came back, so you know the key and the
// request path really work. It never prints the key.
//   Put the key in D:\Company Data\Baalvion Industries Pvt Ltd\Credentials\Anthropic\anthropic-key.json as {"api_key":"sk-ant-..."}
//   (or set ANTHROPIC_API_KEY), then:  node scripts/ai-live-check.cjs
const fs = require('fs');
const file = 'D:/Company Data/Baalvion Industries Pvt Ltd/Credentials/Anthropic/anthropic-key.json';
if (!process.env.ANTHROPIC_API_KEY && fs.existsSync(file)) process.env.ANTHROPIC_API_KEY = JSON.parse(fs.readFileSync(file, 'utf8')).api_key;
if (!process.env.ANTHROPIC_API_KEY) {
  console.log('No key yet. Save {"api_key":"sk-ant-..."} in\n  ' + file + '\nor set ANTHROPIC_API_KEY, then run this again.');
  process.exit(2);
}
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'live-check';
const ai = require('../service/aiText');

(async () => {
  const started = Date.now();
  const out = await ai.complete({ system: 'Reply with one short sentence.', user: 'Say that the connection works.', maxTokens: 60 });
  const { cost_usd: cost, credits } = ai.price(out.usage);
  console.log('The key works. Model:', out.model, '| tokens in/out:', out.usage.input_tokens, '/', out.usage.output_tokens, '| time:', Date.now() - started, 'ms');
  console.log('Credits this call would charge:', credits, '| cost recorded:', cost === null ? 'unknown (set RESEARCH_AI_PRICE_IN and RESEARCH_AI_PRICE_OUT to record it)' : `$${cost}`);
  console.log('Answer:', out.text.slice(0, 200));
})().catch((e) => { console.log('FAILED:', e.status || '', e.message); process.exit(1); });
