import { notFound } from 'next/navigation';
import { DEVELOPER_API_OPEN } from '@/lib/flags';
import Link from 'next/link';
import { Container } from '@/components/ui';
import { Code } from '@/components/site/code';
import { PUBLIC_API_BASE } from '@/lib/api/public-base';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('API documentation', 'Reference for the Baalvion AI developer API: authentication, generations, models, credits, webhooks and errors.', '/docs');

const SECTIONS = [
  ['auth', 'Authentication'], ['models', 'Models and providers'], ['create', 'Create a generation'], ['auto', 'Choose a model for me'], ['files', 'Files'], ['routing', 'Providers and routing'], ['get', 'Get a generation'],
  ['cancel', 'Cancel'], ['permissions', 'Key permissions'], ['workspaces', 'Teams, posts and workflows'], ['sdks', 'Client libraries'], ['credits', 'Credits and usage'], ['webhooks', 'Webhooks'], ['errors', 'Errors'], ['limits', 'Rate limits'],
];

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="heading scroll-mt-24 pt-12 text-2xl text-foreground">{children}</h2>;
}

export default function DocsPage() {
  if (!DEVELOPER_API_OPEN) notFound();
  return (
    <Container className="py-16">
      <div className="grid gap-12 lg:grid-cols-[13rem_1fr]">
        <nav className="hidden lg:block" aria-label="On this page">
          <div className="sticky top-24 space-y-1">
            <p className="eyebrow mb-3">Reference</p>
            {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="block rounded-md px-2 py-1 text-sm text-muted hover:text-foreground">{label}</a>)}
          </div>
        </nav>
        <article className="min-w-0 max-w-3xl space-y-4 text-[0.95rem] leading-relaxed text-muted [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-foreground">
          <p className="eyebrow">API documentation</p>
          <h1 className="heading text-4xl text-foreground">Baalvion AI API</h1>
          <p>Base URL: <code>{PUBLIC_API_BASE}</code>. Requests and responses are JSON. Every response has the shape <code>{'{ "success": true, "data": … }'}</code> or <code>{'{ "success": false, "error": { "code", "message", "details" } }'}</code>.</p>

          <H id="auth">Authentication</H>
          <p>Create a key in <Link href="/dashboard/developer" className="text-accent underline-offset-4 hover:underline">your dashboard</Link> and send it as a bearer token. Keys begin with <code>bv_live_</code>. Generations made with a key are charged to the key owner&apos;s credit balance.</p>
          <Code>{'Authorization: Bearer bv_live_…'}</Code>

          <H id="models">Models and providers</H>
          <p><code>GET /models</code> returns every model currently available to the API, with its parameters, provider and estimated price in credits. <code>GET /models/:id</code> returns one. <code>GET /providers</code> lists the providers that currently have an available model.</p>
          <Code>{`curl ${PUBLIC_API_BASE}/models -H "Authorization: Bearer $BAALVION_API_KEY"`}</Code>
          <p>Models offered by more than one provider share a <code>family</code>, for example <code>flux-dev</code>.</p>

          <H id="create">Create a generation</H>
          <p><code>POST /generations</code>. The same shape works for every provider. The response is <code>202</code> with the job in <code>queued</code> state and the credits reserved for it. Send an <code>Idempotency-Key</code> header to make retries safe: repeating a request with the same key returns the original job.</p>
          <Code title="Request">{`POST /generations
{
  "model": "flux-dev",
  "prompt": "an isometric solar-powered village",
  "parameters": { "aspect_ratio": "4:3", "num_images": 2 }
}`}</Code>
          <p>Unknown or unsupported settings are rejected with <code>400</code>; nothing is silently ignored. Inputs that take a file (for example <code>image</code>) expect <code>{'{ "type": "output", "id": "<output id>" }'}</code> from an earlier generation, or <code>{'{ "type": "upload", "id": "<file id>" }'}</code> from <a href="#files">an upload</a>.</p>
          <Code title="Response 202">{`{
  "success": true,
  "data": {
    "id": "6f1c…",
    "status": "queued",
    "model": { "id": "flux-dev", "name": "FLUX.1 dev" },
    "provider": { "id": "fal", "name": "fal.ai" },
    "routing": { "strategy": "priority", "reason": "configured provider priority", "failedOver": false },
    "estimatedCredits": 10,
    "chargedCredits": null,
    "outputs": []
  }
}`}</Code>

          <H id="auto">Choose a model for me</H>
          <p>Send <code>{'"model": "auto"'}</code> with a <code>task</code> and, optionally, a <code>mode</code> (<code>auto</code>, <code>best_quality</code> or <code>lowest_cost</code>) and <code>max_credits</code>. <code>POST /models/select</code> takes the same fields and returns the ranking and the reasons without charging anything. Quality is ranked by catalogue tier until benchmark results are recorded, and the response says so.</p>
          <Code>{`{ "model": "auto", "task": "text_to_image", "mode": "lowest_cost",
  "max_credits": 20, "prompt": "A lighthouse at dawn" }`}</Code>

          <H id="files">Files</H>
          <p><code>POST /uploads</code> takes the file itself as the request body. Images up to 25 MB, audio 50 MB, video 200 MB. Files are private, expire after seven days unless you send <code>X-Expires-In</code> (300 to 2592000 seconds), and can be removed with <code>DELETE /uploads/:id</code>. Camera metadata is removed from images, not from video or audio.</p>
          <Code>{`curl -X POST ${PUBLIC_API_BASE}/uploads \\
  -H "Authorization: Bearer $BAALVION_API_KEY" \\
  -H "Content-Type: application/octet-stream" \\
  -H "X-Filename: product.jpg" \\
  --data-binary @product.jpg`}</Code>

          <H id="routing">Providers and routing</H>
          <p>You do not need to choose a provider. When you do, add <code>{'"provider": "replicate"'}</code> and the request is never moved elsewhere. Otherwise <code>routing</code> may be <code>priority</code> (default), <code>lowest_cost</code>, <code>fastest</code> or <code>balanced</code>. Only providers that support all your settings are considered. Speed-based choices fall back to priority until there is enough recent data, and the response&apos;s <code>routing.reason</code> always says how the choice was made.</p>
          <p>If the chosen provider certainly refused the work (for example it is out of capacity), the job may move to another provider that costs no more than your quote. A job that may already be running is never resubmitted.</p>

          <H id="get">Get a generation</H>
          <p><code>GET /generations/:id</code>. Status moves from <code>queued</code> through <code>submitted</code> and <code>running</code> to <code>succeeded</code>, <code>failed</code> or <code>canceled</code>. On success, <code>outputs</code> holds signed URLs that stay valid for 15 minutes; fetch the job again for fresh links.</p>
          <Code>{`{
  "status": "succeeded",
  "chargedCredits": 10,
  "outputs": [
    { "id": "…", "kind": "image", "width": 1152, "height": 864, "url": "https://…", "downloadUrl": "https://…" }
  ]
}`}</Code>

          <p><code>GET /generations</code> lists your recent generations, newest first (<code>limit</code>, <code>before</code>).</p>

          <H id="cancel">Cancel</H>
          <p><code>POST /generations/:id/cancel</code> cancels a job that has not started yet and returns its credits. Once a model has begun work, or where a provider has no cancel operation, it can no longer be cancelled.</p>

          <H id="permissions">Key permissions and limits</H>
          <p>Each key has its own permissions, set in your dashboard: <code>generate</code> (models, generations, uploads, writing), <code>content</code> (teams, library, brands, drafts, figures), <code>publish</code> (scheduling posts) and <code>workflows</code>. A new key can only generate. You can also set the most a key may spend in a calendar month; work still running counts, and a request over the limit is refused with <code>402 KEY_LIMIT_REACHED</code>.</p>

          <H id="workspaces">Teams, posts and workflows</H>
          <p><code>GET /workspaces</code> lists the workspaces the key&apos;s owner belongs to. The same roles apply as on screen. Inviting and removing people is done on screen only.</p>
          <Code>{`GET    /workspaces/:ws                 /members  /dashboard  /activity
GET    /workspaces/:ws/files           POST sends a file as the body
GET    /workspaces/:ws/brands          /social-accounts  /analytics
GET    /workspaces/:ws/posts           POST creates a draft
PATCH  /workspaces/:ws/posts/:id       DELETE removes it
POST   /workspaces/:ws/posts/:id/schedule   { "at": "2027-01-15T09:30:00Z" }
POST   /workspaces/:ws/copy            { "action": "caption", "brief": "…" }
GET    /workspaces/:ws/copy/:id
GET    /workspaces/:ws/workflows
POST   /workspaces/:ws/workflows/:id/runs   { "inputs": {…}, "maxCredits": 50 }
GET    /workspaces/:ws/runs/:id        POST …/approve  …/cancel`}</Code>
          <p>A workflow that schedules posts needs the <code>publish</code> permission as well as <code>workflows</code>.</p>

          <H id="sdks">Client libraries</H>
          <p>Single files with no dependencies, to copy into your project: <a href="/sdk/baalvion.mjs" download>baalvion.mjs</a> (Node 18+) and <a href="/sdk/baalvion.py" download>baalvion.py</a> (Python 3.8+). Both add an idempotency key to generations, retry only what is safe to repeat, and check webhook signatures. Use them on a server, never in a web page.</p>
          <Code title="JavaScript">{`import { Baalvion } from './baalvion.mjs';

const ai = new Baalvion(process.env.BAALVION_API_KEY);
const job = await ai.generations.create({ model: 'auto', task: 'text_to_image', prompt: 'A red bicycle' });
const done = await ai.generations.wait(job.id);
console.log(done.outputs[0].url);`}</Code>
          <Code title="Python">{`import os
from baalvion import Baalvion

ai = Baalvion(os.environ["BAALVION_API_KEY"])
job = ai.generate(model="auto", task="text_to_image", prompt="A red bicycle")
done = ai.wait_generation(job["id"])
print(done["outputs"][0]["url"])`}</Code>

          <H id="credits">Credits and usage</H>
          <p><code>GET /credits</code> returns <code>available</code>, <code>held</code> (reserved by running jobs) and a breakdown by source. <code>GET /usage</code> returns your daily request counts, recent requests and credits used. You are never charged more than <code>estimatedCredits</code>; failed jobs are refunded in full.</p>

          <H id="webhooks">Webhooks</H>
          <p>Register an HTTPS endpoint in your dashboard to receive <code>generation.succeeded</code> and <code>generation.failed</code> for jobs created through the API. Each delivery carries <code>Baalvion-Signature: t=&lt;unix&gt;,v1=&lt;hex&gt;</code>, an HMAC-SHA256 of <code>{'`${t}.${rawBody}`'}</code> with your endpoint secret. Reject deliveries older than five minutes. Failed deliveries are retried with backoff up to eight times.</p>
          <Code title="Verify (Node.js)">{`import crypto from 'node:crypto';

function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(\`\${t}.\${rawBody}\`).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}`}</Code>

          <H id="errors">Errors</H>
          <ul className="list-disc space-y-1 pl-5">
            <li><code>400 BAD_REQUEST</code>: the input does not match the model; <code>details</code> names each field.</li>
            <li><code>401 INVALID_API_KEY</code>: missing, malformed or revoked key.</li>
            <li><code>402 INSUFFICIENT_CREDITS</code>: <code>details.needed</code> and <code>details.available</code> say by how much.</li>
            <li><code>402 KEY_LIMIT_REACHED</code>: this key&apos;s monthly limit.</li>
            <li><code>403 KEY_SCOPE</code>: the key lacks the permission for this request.</li>
            <li><code>404 NOT_FOUND</code>: unknown model, or a generation that is not yours.</li>
            <li><code>429 RATE_LIMITED</code> or <code>TOO_MANY_ACTIVE_JOBS</code>: slow down; honour <code>Retry-After</code>.</li>
            <li><code>503 MODEL_*</code>: the model is not available to you yet or right now.</li>
            <li>A failed job carries <code>error.code</code> such as <code>CONTENT_BLOCKED</code>, <code>PROVIDER_REJECTED_INPUT</code>, <code>PROVIDER_FAILED</code> or <code>TIMEOUT</code>. Provider error text is not passed through.</li>
          </ul>

          <H id="limits">Rate limits</H>
          <p>Each key allows 60 requests a minute by default, and each account can have five generations running at once. Contact us if you need more.</p>
        </article>
      </div>
    </Container>
  );
}
