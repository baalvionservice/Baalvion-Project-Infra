import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { publicData } from '@/lib/public';
import { SITE } from '@/lib/site';

export const revalidate = 300;
export const metadata = meta('Developer API', 'Upload videos, make versions and read results from your own program, with an API key.', '/developers');

const BASE = `${SITE.url}/api/v1`;

const CALLS: [string, string, string][] = [
  ['GET', '/credits', 'Your credit balance and its history.'],
  ['GET', '/campaigns', 'Your campaigns, with status, price, views and number of videos.'],
  ['POST', '/campaigns', 'Create a campaign. It starts as a draft; you approve its price and pay in the brand portal.'],
  ['GET', '/campaigns/{id}', 'One campaign: its details, results and every post.'],
  ['GET', '/campaigns/{id}/videos', 'The videos you uploaded and every version made from them, with each version’s status.'],
  ['POST', '/campaigns/{id}/videos?name=clip.mp4&rights=1', 'Upload a video. Send the file as the body with Content-Type: application/octet-stream. rights=1 says the video is yours to use. Add ai=1 if it is AI-made.'],
  ['DELETE', '/campaigns/{id}/videos/{videoId}', 'Remove an uploaded video and its versions, if no creator holds or has posted one.'],
  ['POST', '/campaigns/{id}/videos/{videoId}/versions', 'Make versions. Each costs credits. See the body below.'],
  ['POST', '/campaigns/{id}/versions/review', 'Approve or reject finished versions: {"ids":[1,2],"decision":"approved"}.'],
  ['GET', '/versions/{id}/file', 'Download a finished version (MP4).'],
  ['GET', '/videos/{id}/file', 'Download a video you uploaded.'],
];

const sh = `# Your balance
curl ${BASE}/credits \\
  -H "Authorization: Bearer $CTM_API_KEY"

# Upload a video to campaign 12
curl -X POST "${BASE}/campaigns/12/videos?name=launch.mp4&rights=1" \\
  -H "Authorization: Bearer $CTM_API_KEY" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @launch.mp4

# Make versions: 2 opening lines x 3 shapes = 6 versions
curl -X POST ${BASE}/campaigns/12/videos/34/versions \\
  -H "Authorization: Bearer $CTM_API_KEY" \\
  -H "Idempotency-Key: order-1001-attempt-1" \\
  -H "Content-Type: application/json" \\
  -d '{"hooks":["Watch this first","Our best seller"],"shapes":["9:16","1:1","16:9"]}'`;

const mcpConfig = `{
  "mcpServers": {
    "controlthemarket": {
      "command": "node",
      "args": ["/full/path/to/ctm-mcp.mjs"],
      "env": { "CTM_API_KEY": "ctm_your_key_here" }
    }
  }
}`;

const body = `{
  "hooks": ["Watch this first"],          // 1 to 50 opening lines shown on the video
  "captions": [],                          // optional, up to 50
  "shapes": ["9:16", "1:1", "16:9"],       // vertical, square, wide
  "styles": ["classic"],                   // optional, one or more looks
  "start_offsets": [0]                     // optional, seconds into the video to start from
}`;

export default async function Developers() {
  const plans = await publicData<{ credits_per_version: number }>('/plans');
  const each = plans?.credits_per_version;
  return (
    <Page trail={[['Developer API', '/developers']]}>
      <article className="policy">
        <h1>Developer API</h1>
        <p className="lead">Upload videos, make versions and read results from your own program. It does what the brand portal does for videos and campaigns, using credits from your account.</p>

        <section id="keys"><h2>Get a key</h2>
          <p>Sign in to the <Link href="/brand">brand portal</Link>, open <strong>Developers</strong>, and make a key. Only the account owner can do this. The key is shown once, so copy it then. Keep it secret: anyone with it can spend your credits. You can have five keys and revoke any of them at once.</p>
          <p>Send the key on every call:</p>
          <pre>Authorization: Bearer ctm_your_key_here</pre>
          <p>A key can work with your campaigns, videos and versions. It cannot change your company details, team, plan or payments, and it cannot see anyone else’s data.</p>
        </section>

        <section id="calls"><h2>Calls</h2>
          <p>The base address is <code>{BASE}</code>. Requests and replies are JSON, except video files.</p>
          <div className="table-wrap"><table>
            <thead><tr><th>Call</th><th>What it does</th></tr></thead>
            <tbody>{CALLS.map(([m, p, d]) => <tr key={m + p}><td><code>{m} {p}</code></td><td>{d}</td></tr>)}</tbody>
          </table></div>
        </section>

        <section id="versions"><h2>Making versions</h2>
          <p>One version is made for every opening line, look, shape and starting point you ask for. {each ? `Each costs ${each} credit${each === 1 ? '' : 's'}.` : 'Each costs credits.'} If you do not have enough credits the call fails with <code>NO_CREDITS</code> and nothing is charged. Versions are made in the background; read the video list to see each one’s status, and download it when it is <code>ready</code>.</p>
          <pre>{body}</pre>
        </section>

        <section id="examples"><h2>Examples</h2>
          <pre>{sh}</pre>
        </section>

        <section id="mcp"><h2>Use it from an AI assistant (MCP)</h2>
          <p>An AI assistant that supports the Model Context Protocol, such as Claude Desktop or Claude Code, can work with your campaigns for you: upload a video, make versions, check the results and download the finished videos. It uses the same API and the same key.</p>
          <ol>
            <li>Download <a href="/mcp/ctm-mcp.mjs" download>ctm-mcp.mjs</a>. It is one file with nothing to install. You need Node 18 or newer.</li>
            <li>Add it to your assistant’s MCP settings, with your key:</li>
          </ol>
          <pre>{mcpConfig}</pre>
          <p>In Claude Code you can run: <code>claude mcp add controlthemarket -e CTM_API_KEY=ctm_your_key_here -- node /full/path/to/ctm-mcp.mjs</code></p>
          <p>The assistant gets these tools: <code>get_credits</code>, <code>list_campaigns</code>, <code>get_campaign</code>, <code>create_campaign</code>, <code>list_videos</code>, <code>upload_video</code>, <code>make_versions</code>, <code>review_versions</code> and <code>download_version</code>. Your key stays on your computer and is sent only to {SITE.url}. Files are read and saved only inside one folder: the folder where the server starts, or the one you name in <code>CTM_FILES_DIR</code>. Uploads must be MP4 or MOV, and a download never replaces an existing file. Making versions spends credits, so keep your assistant set to ask before it runs a tool.</p>
        </section>

        <section id="safe"><h2>Sending a request twice safely</h2>
          <p>Add an <code>Idempotency-Key</code> header (8 to 100 characters) to any POST or DELETE. If your program sends the same request again with the same key, for example after a timeout, it is carried out once and the first reply is sent back, with the header <code>Idempotent-Replay: true</code>. Keys are remembered for 24 hours. Using a key again for a different request returns <code>IDEMPOTENCY_MISMATCH</code>. Use a new key for each new job.</p>
        </section>

        <section id="limits"><h2>Limits and errors</h2>
          <ul>
            <li>60 calls a minute for each key. Over that you get status 429 and code <code>RATE_LIMITED</code>. Wait a minute and try again.</li>
            <li>Videos can be up to 200 MB and between 2 seconds and 3 minutes long (MP4 or MOV).</li>
            <li>An error looks like <code>{`{"error":{"code":"NO_CREDITS","message":"..."}}`}</code>. Use the code in your program and show the message to people.</li>
            <li>401 means the key is missing, wrong or revoked. 404 means the thing does not exist or is not yours.</li>
          </ul>
        </section>

        <p className="muted small">Questions about the API? Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>
      </article>
    </Page>
  );
}
