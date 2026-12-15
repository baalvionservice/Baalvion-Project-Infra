#!/usr/bin/env node
// Control The Market, MCP server. Lets an AI assistant that speaks the Model Context Protocol (Claude Desktop,
// Claude Code and others) work with your campaigns, videos and versions through the developer API.
// One file, no packages to install. Needs Node 18 or newer.
//
//   CTM_API_KEY=ctm_... node ctm-mcp.mjs
//
// CTM_API_URL changes the API address (default https://controlthemarket.com/api/v1).
// The key stays on your computer and is sent only to that address.
// Files are read and saved only inside one folder: CTM_FILES_DIR (default: the folder the server was started in).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const KEY = process.env.CTM_API_KEY || '';
const BASE = (process.env.CTM_API_URL || 'https://controlthemarket.com/api/v1').replace(/\/+$/, '');
const VERSION = '1.0.0';
const FOLDER = fs.realpathSync(path.resolve(process.env.CTM_FILES_DIR || process.cwd()));
// A file the assistant names must sit inside the chosen folder, so a bad instruction cannot reach other files.
function inFolder(p, { mustExist }) {
  const full = path.resolve(FOLDER, String(p));
  const real = mustExist ? fs.realpathSync(full) : path.join(fs.realpathSync(path.dirname(full)), path.basename(full));
  if (real !== FOLDER && !real.startsWith(FOLDER + path.sep)) throw new Error(`Files must be inside ${FOLDER}. Set CTM_FILES_DIR to use another folder.`);
  return real;
}
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];

async function call(method, route, { json, file, query, headers } = {}) {
  if (!KEY) throw new Error('Set the CTM_API_KEY environment variable to your API key (made under Developers in the brand portal).');
  const url = new URL(`${BASE}${route}`);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(file ? { 'Content-Type': 'application/octet-stream' } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : file,
  });
  return res;
}
async function data(method, route, options) {
  const res = await call(method, route, options);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${body?.error?.message || `Request failed (${res.status})`}${body?.error?.code ? ` [${body.error.code}]` : ''}`);
  return body;
}
const id = { type: 'integer', minimum: 1 };

const TOOLS = [
  { name: 'get_credits', description: 'Your credit balance and recent credit history.', inputSchema: { type: 'object', properties: {} },
    run: () => data('GET', '/credits') },
  { name: 'list_campaigns', description: 'Your campaigns with status, price, views and number of videos.', inputSchema: { type: 'object', properties: {} },
    run: () => data('GET', '/campaigns') },
  { name: 'get_campaign', description: 'One campaign: its details, results and every post.', inputSchema: { type: 'object', properties: { campaign_id: id }, required: ['campaign_id'] },
    run: (a) => data('GET', `/campaigns/${a.campaign_id}`) },
  { name: 'create_campaign', description: 'Create a campaign as a draft. The company approves its price and pays in the brand portal.',
    inputSchema: { type: 'object', required: ['title', 'objective', 'brief', 'platforms', 'starts_at', 'ends_at', 'requested_budget_paise'], properties: {
      title: { type: 'string', minLength: 5, maxLength: 120 }, objective: { type: 'string', minLength: 5, maxLength: 300 }, brief: { type: 'string', minLength: 20, maxLength: 5000 },
      platforms: { type: 'array', items: { enum: ['youtube', 'instagram', 'facebook', 'tiktok'] }, minItems: 1 },
      starts_at: { type: 'string', description: 'ISO date, for example 2026-12-20' }, ends_at: { type: 'string', description: 'ISO date, after the start and in the future' },
      requested_budget_paise: { type: 'integer', minimum: 100000, description: 'Budget in paise (100 paise = 1 rupee)' },
      landing_url: { type: 'string' }, country: { type: 'string', description: 'Two letters, default IN' }, language: { type: 'string' },
      disclosure_tag: { enum: ['#Ad', '#Sponsored', 'Paid partnership'] }, allowed_edits: { type: 'string' }, prohibited_claims: { type: 'string' },
    } },
    run: (a) => data('POST', '/campaigns', { json: a }) },
  { name: 'list_videos', description: 'The videos uploaded to a campaign and every version made from them, with each version\'s status.',
    inputSchema: { type: 'object', properties: { campaign_id: id }, required: ['campaign_id'] }, run: (a) => data('GET', `/campaigns/${a.campaign_id}/videos`) },
  { name: 'upload_video', description: 'Upload a video file from this computer to a campaign. Only use it for a video the company owns or may use.',
    inputSchema: { type: 'object', required: ['campaign_id', 'file_path', 'confirm_rights'], properties: {
      campaign_id: id, file_path: { type: 'string', description: 'Path to an MP4 or MOV file, 2 seconds to 3 minutes long' },
      confirm_rights: { type: 'boolean', description: 'Must be true: the company owns this video or may use it, and allows it to be edited and posted as paid promotion' },
      ai_content: { type: 'boolean', description: 'True if the video is AI-made' },
    } },
    run: async (a) => {
      if (a.confirm_rights !== true) throw new Error('Ask the company first. confirm_rights must be true to upload.');
      const from = inFolder(a.file_path, { mustExist: true });
      if (!/\.(mp4|mov)$/i.test(from)) throw new Error('Only MP4 or MOV files can be uploaded.');
      const file = fs.readFileSync(from);
      return data('POST', `/campaigns/${a.campaign_id}/videos`, { file, query: { name: path.basename(from), rights: 1, ai: a.ai_content ? 1 : undefined } });
    } },
  { name: 'make_versions', description: 'Make versions of an uploaded video: one for every opening line, look, shape and starting point. Each version costs credits, so check the balance and tell the company the cost first.',
    inputSchema: { type: 'object', required: ['campaign_id', 'video_id', 'hooks', 'shapes'], properties: {
      campaign_id: id, video_id: id, hooks: { type: 'array', items: { type: 'string', minLength: 2, maxLength: 90 }, minItems: 1, maxItems: 50 },
      shapes: { type: 'array', items: { enum: ['9:16', '1:1', '16:9'] }, minItems: 1 }, captions: { type: 'array', items: { type: 'string' } },
      styles: { type: 'array', items: { type: 'string' }, description: 'Optional looks, for example classic, spotlight, clean' }, start_offsets: { type: 'array', items: { type: 'number' } },
      idempotency_key: { type: 'string', description: 'A unique value for this job (8 to 100 characters). Reusing it never charges twice.' },
    } },
    run: ({ campaign_id: c, video_id: v, idempotency_key: key, ...rest }) => data('POST', `/campaigns/${c}/videos/${v}/versions`, { json: rest, headers: key ? { 'Idempotency-Key': key } : undefined }) },
  { name: 'review_versions', description: 'Approve or reject finished versions.', inputSchema: { type: 'object', required: ['campaign_id', 'ids', 'decision'], properties: {
    campaign_id: id, ids: { type: 'array', items: id, minItems: 1 }, decision: { enum: ['approved', 'rejected'] } } },
    run: (a) => data('POST', `/campaigns/${a.campaign_id}/versions/review`, { json: { ids: a.ids, decision: a.decision } }) },
  { name: 'download_version', description: 'Download a finished version (MP4) to a file on this computer.', inputSchema: { type: 'object', required: ['version_id', 'save_to'], properties: {
    version_id: id, save_to: { type: 'string', description: 'Where to save the .mp4 file' } } },
    run: async (a) => {
      const to = inFolder(a.save_to, { mustExist: false });
      if (!/\.mp4$/i.test(to)) throw new Error('Save to a file name ending in .mp4.');
      const res = await call('GET', `/versions/${a.version_id}/file`);
      if (!res.ok) throw new Error(`Could not download (${res.status}). The version may not be ready yet.`);
      const bytes = Buffer.from(await res.arrayBuffer());
      try { fs.writeFileSync(to, bytes, { flag: 'wx' }); } catch (err) { throw new Error(err.code === 'EEXIST' ? 'That file already exists. Choose a new name.' : err.message); } // 'wx' refuses to replace a file, with no check-then-write gap
      return { saved: to, bytes: bytes.length };
    } },
];

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

async function handle(msg) {
  const { id: rid, method, params } = msg;
  if (rid === undefined) return; // a notification: nothing to answer
  try {
    if (method === 'initialize') {
      const asked = params?.protocolVersion;
      return send({ id: rid, result: { protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0], capabilities: { tools: {} }, serverInfo: { name: 'controlthemarket', version: VERSION } } });
    }
    if (method === 'ping') return send({ id: rid, result: {} });
    if (method === 'tools/list') return send({ id: rid, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return send({ id: rid, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
      try {
        const out = await tool.run(params.arguments || {});
        return send({ id: rid, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
      } catch (err) {
        return send({ id: rid, result: { isError: true, content: [{ type: 'text', text: err.message }] } });
      }
    }
    return send({ id: rid, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (err) {
    return send({ id: rid, error: { code: -32603, message: err.message } });
  }
}

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  handle(msg);
});
