import Link from 'next/link';
import { Container } from '@/components/ui';
import { Code } from '@/components/site/code';
import { PUBLIC_API_BASE } from '@/lib/api/public-base';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('API documentation', 'Reference for the Baalvion AI developer API: authentication, generations, models, credits, webhooks and errors.', '/docs');

const SECTIONS = [
  ['auth', 'Authentication'], ['models', 'List models'], ['create', 'Create a generation'], ['get', 'Get a generation'],
  ['cancel', 'Cancel'], ['credits', 'Credits'], ['webhooks', 'Webhooks'], ['errors', 'Errors'], ['limits', 'Rate limits'],
];

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="heading scroll-mt-24 pt-12 text-2xl text-foreground">{children}</h2>;
}

export default function DocsPage() {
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

          <H id="models">List models</H>
          <p><code>GET /models</code> returns every model currently available, with its parameters and price in credits per unit.</p>
          <Code>{`curl ${PUBLIC_API_BASE}/models -H "Authorization: Bearer $BAALVION_API_KEY"`}</Code>

          <H id="create">Create a generation</H>
          <p><code>POST /generations</code> with a model id and its input. The response is <code>202</code> with the job in <code>queued</code> state and the credits reserved for it. Send an <code>Idempotency-Key</code> header to make retries safe: repeating a request with the same key returns the original job instead of starting a second one.</p>
          <Code title="Request">{`POST /generations
{
  "model": "flux-dev",
  "input": {
    "prompt": "an isometric solar-powered village",
    "aspect_ratio": "4:3",
    "num_images": 2
  }
}`}</Code>
          <Code title="Response 202">{`{
  "success": true,
  "data": {
    "id": "6f1c…",
    "status": "queued",
    "model": { "id": "flux-dev", "name": "FLUX.1 dev" },
    "estimatedCredits": 10,
    "chargedCredits": null,
    "outputs": []
  }
}`}</Code>
          <p>Inputs that take a file (for example <code>image</code> on image-to-image models) expect <code>{'{ "type": "output", "id": "<output id>" }'}</code>, referring to an output from one of your earlier generations.</p>

          <H id="get">Get a generation</H>
          <p><code>GET /generations/:id</code>. Status moves from <code>queued</code> through <code>submitted</code> and <code>running</code> to <code>succeeded</code>, <code>failed</code> or <code>canceled</code>. On success, <code>outputs</code> holds signed URLs that stay valid for 15 minutes; fetch the job again for fresh links.</p>
          <Code>{`{
  "status": "succeeded",
  "chargedCredits": 10,
  "outputs": [
    { "id": "…", "kind": "image", "width": 1152, "height": 864, "url": "https://…", "downloadUrl": "https://…" }
  ]
}`}</Code>

          <H id="cancel">Cancel</H>
          <p><code>POST /generations/:id/cancel</code> cancels a job that has not started yet and returns its credits. Once a model has begun work the job can no longer be cancelled.</p>

          <H id="credits">Credits</H>
          <p><code>GET /credits</code> returns <code>available</code>, <code>held</code> (reserved by running jobs) and a breakdown by source. You are never charged more than <code>estimatedCredits</code>; failed jobs are refunded in full.</p>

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
            <li><code>404 NOT_FOUND</code>: unknown model, or a generation that is not yours.</li>
            <li><code>429 RATE_LIMITED</code> or <code>TOO_MANY_ACTIVE_JOBS</code>: slow down; honour <code>Retry-After</code>.</li>
            <li><code>503 MODEL_*</code>: the model is temporarily unavailable.</li>
          </ul>

          <H id="limits">Rate limits</H>
          <p>Each key allows 60 requests a minute by default, and each account can have five generations running at once. Contact us if you need more.</p>
        </article>
      </div>
    </Container>
  );
}
