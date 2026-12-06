import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { getModels } from '@/lib/api/public';
import { ButtonLink, Container } from '@/components/ui';
import { CategoryArt } from '@/components/art/category-art';
import { ModelCard, TASK_LABEL } from '@/components/site/model-card';
import { CodeTabs } from '@/components/site/code-tabs';
import { PUBLIC_API_BASE } from '@/lib/api/public-base';
import { unitLabel } from '@/lib/format';
import type { Model, ModelParam } from '@/lib/types';
import { pageMeta } from '@/lib/seo';
import { PRICE_BASIS, studioHref } from '@/lib/models';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

export const revalidate = 300;

export async function generateStaticParams() {
  return ((await getModels()) ?? []).map((m) => ({ id: m.id }));
}

async function find(id: string) {
  const all = await getModels();
  return { model: all?.find((m) => m.id === id) ?? null, all: all ?? [] };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { model } = await find((await params).id);
  return model ? pageMeta(`${model.name} on ${model.provider.name}: ${TASK_LABEL[model.task] ?? model.task}`, model.description, `/models/${model.id}`) : {};
}

function exampleInput(m: Model) {
  const out: Record<string, unknown> = {};
  for (const p of m.params) {
    if (p.advanced) continue;
    if (p.type === 'media') out[p.name] = { type: 'output', id: '<output id from an earlier generation>' };
    else if (p.type === 'text' && p.required) out[p.name] = p.label === 'Script' ? 'Welcome to Baalvion AI.' : 'a lighthouse on a cliff at dawn, cinematic light';
    else if (p.default !== undefined) out[p.name] = p.default;
  }
  return out;
}

function allowed(p: ModelParam) {
  if (p.type === 'enum') return p.values!.length > 6 ? `${p.values!.slice(0, 6).join(', ')}, …` : p.values!.join(', ');
  if (p.type === 'int' || p.type === 'number') return `${p.min} to ${p.max}`;
  if (p.type === 'text') return p.max ? `up to ${p.max.toLocaleString()} characters` : 'text';
  if (p.type === 'media') return `${p.media} reference`;
  return 'true or false';
}

export default async function ModelPage({ params }: { params: Promise<{ id: string }> }) {
  const { model, all } = await find((await params).id);
  if (!model) notFound();
  const { prompt, ...parameters } = exampleInput(model) as { prompt?: string } & Record<string, unknown>;
  const offeredBy = all.filter((m) => m.family === model.family);
  // `model` names the model itself; `provider` pins it to one supplier and may be left out.
  const body = { model: model.family, ...(prompt ? { prompt } : {}), parameters, ...(offeredBy.length > 1 ? { provider: model.provider.id } : {}) };
  const json = JSON.stringify(body, null, 2);
  const related = all.filter((m) => m.category === model.category && m.family !== model.family).slice(0, 4);
  const studio = studioHref(model);

  return (
    <>
      <section className="border-b border-foreground bg-ink text-paper">
        <Container className="grid gap-10 py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Link href="/models" className="focus-ring inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-paper/60 hover:text-paper"><ArrowLeft className="h-3.5 w-3.5" /> All models</Link>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="tag bg-accent text-ink">{TASK_LABEL[model.task] ?? model.task}</span>
              <span className="tag bg-paper/10 capitalize">{model.category}</span>
              <span className="tag bg-paper/10 capitalize">{model.tier}</span>
              <span className="tag bg-paper/10">{model.provider.name}</span>
              {model.commercialUse === 'permitted' && <span className="tag bg-paper/10">Commercial use</span>}
            </div>
            <h1 className="display mt-6 text-[clamp(2.8rem,6vw,5.5rem)]">{model.name}</h1>
            <p className="mt-6 max-w-lg text-lg text-paper/75">{model.description}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href={studio} size="lg" variant="signal">{model.category === 'text' ? 'Use it for writing' : 'Try it in the studio'} <ArrowRight className="h-4 w-4" /></ButtonLink>
              <ButtonLink href="#api" size="lg" className="!bg-transparent !text-paper ring-1 ring-paper/40 hover:!bg-paper/10">Use the API</ButtonLink>
            </div>
            {!model.available && <p className="mt-4 font-mono text-xs uppercase tracking-wider text-accent">Not yet available</p>}
          </div>
          <CategoryArt kind={model.category} seed={model.id} className="aspect-[4/3] w-full border border-paper/20" />
        </Container>
      </section>

      <Container className="grid gap-12 py-16 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-16">
          <section>
            <h2 className="heading text-3xl">Inputs</h2>
            <div className="mt-6 overflow-x-auto border border-foreground">
              <table className="w-full text-left text-sm">
                <thead className="bg-foreground font-mono text-[0.7rem] uppercase tracking-wider text-ground">
                  <tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Accepts</th><th className="px-4 py-3 font-medium">Default</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {model.params.map((p) => (
                    <tr key={p.name}>
                      <td className="px-4 py-3 align-top"><code className="font-mono text-[0.82rem] font-medium">{p.name}</code>{p.required && <span className="ml-2 font-mono text-[0.65rem] uppercase text-accent-strong">required</span>}<p className="mt-0.5 text-xs text-muted">{p.label}</p></td>
                      <td className="px-4 py-3 align-top text-muted">{allowed(p)}</td>
                      <td className="px-4 py-3 align-top font-mono text-xs">{p.default === undefined ? '—' : String(p.default)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {DEVELOPER_API_OPEN && (
          <section id="api" className="scroll-mt-24">
            <h2 className="heading text-3xl">API</h2>
            <p className="mt-3 max-w-2xl text-muted">Submit a job, then poll it or receive a webhook. Full reference in the <Link href="/docs" className="text-foreground underline underline-offset-4">API docs</Link>.</p>
            <div className="mt-6">
              <CodeTabs tabs={[
                { label: 'cURL', code: `curl ${PUBLIC_API_BASE}/generations \\\n  -H "Authorization: Bearer $BAALVION_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '${JSON.stringify(body)}'` },
                { label: 'JavaScript', code: `const res = await fetch('${PUBLIC_API_BASE}/generations', {\n  method: 'POST',\n  headers: {\n    Authorization: \`Bearer \${process.env.BAALVION_API_KEY}\`,\n    'Content-Type': 'application/json',\n    'Idempotency-Key': crypto.randomUUID(),\n  },\n  body: JSON.stringify(${json.replace(/\n/g, '\n  ')}),\n});\nconst { data: job } = await res.json();` },
                { label: 'Python', code: `import os, uuid, requests\n\njob = requests.post(\n    "${PUBLIC_API_BASE}/generations",\n    headers={\n        "Authorization": f"Bearer {os.environ['BAALVION_API_KEY']}",\n        "Idempotency-Key": str(uuid.uuid4()),\n    },\n    json=${json.replace(/: true/g, ': True').replace(/: false/g, ': False').replace(/\n/g, '\n    ')},\n).json()["data"]` },
              ]} />
            </div>
          </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="border border-foreground p-5">
            <p className="eyebrow">Price</p>
            {model.pricing?.creditsPerUnit ? (
              <p className="mt-3"><span className="font-display text-5xl font-semibold tabular-nums tracking-[-0.05em]">{model.pricing.creditsPerUnit}</span> <span className="text-muted">credits {unitLabel[model.pricing.unit]}</span></p>
            ) : <p className="mt-3 text-muted">Not priced yet.</p>}
            <p className="mt-2 font-mono text-[0.65rem] uppercase tracking-wider text-muted">{PRICE_BASIS[model.priceBasis]}{model.priceCheckedAt ? ` · ${new Date(model.priceCheckedAt).toLocaleDateString('en-IN')}` : ''}</p>
            <p className="mt-3 text-xs text-muted">The studio shows the exact total for your settings before you generate. Failed generations are refunded.</p>
          </div>
          {model.typicalSeconds && <div className="border border-foreground p-5"><p className="eyebrow">Typical time</p><p className="mt-2 font-display text-2xl font-semibold tracking-tight">~{Math.round(model.typicalSeconds / 60)} min</p></div>}
          <div className="border border-foreground p-5">
            <p className="eyebrow">Provider</p>
            <p className="mt-2 text-sm font-medium">{model.provider.name}</p>
            {offeredBy.length > 1 && (
              <ul className="mt-2 space-y-1 text-sm">
                {offeredBy.filter((m) => m.id !== model.id).map((m) => <li key={m.id}><Link href={`/models/${m.id}`} className="text-muted underline underline-offset-4 hover:text-foreground">Also on {m.provider.name}</Link></li>)}
              </ul>
            )}
          </div>
          <div className="border border-foreground p-5">
            <p className="eyebrow">Licence</p>
            <p className="mt-2 text-sm">{model.commercialUse === 'permitted' ? 'The provider lists commercial use for this model.' : model.commercialUse === 'restricted' ? 'Commercial use is restricted by the model licence.' : 'Commercial terms are still being confirmed.'}</p>
          </div>
        </aside>
      </Container>

      {related.length > 0 && (
        <section className="border-t border-foreground py-16">
          <Container>
            <h2 className="heading text-3xl">More {model.category === '3d' ? '3D' : model.category} models</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{related.map((m) => <ModelCard key={m.id} model={m} />)}</div>
          </Container>
        </section>
      )}
    </>
  );
}
