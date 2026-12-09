/**
 * @file llms.ts
 * @description Builds /llms.txt (https://llmstxt.org): a plain-Markdown summary of
 * the site for AI assistants and answer engines, from the same content as the
 * pages, including which features are available and which are coming.
 */

import {
  API_PLANS,
  APP_PLANS,
  AUDIENCES,
  COMPANY,
  FAQ,
  FEATURES,
  GLOSSARY,
  ONE_LINER,
  PRICING_NOTE,
  PRODUCT_NAME,
  STAGE,
  SUMMARY,
  formatPrice,
} from './site';
import { absoluteUrl } from '@/lib/seo';

function plans(list: typeof APP_PLANS): string {
  return list
    .map((p) => `- ${p.name}: ${p.prefix ? `${p.prefix} ` : ''}${formatPrice(p)}${p.priceUsd ? ` a ${p.period}` : ''} (${p.for}). ${p.includes.join('; ')}.`)
    .join('\n');
}

export function buildLlmsTxt(): string {
  const available = FEATURES.filter((f) => f.status === 'available');
  const coming = FEATURES.filter((f) => f.status === 'coming');
  const link = (title: string, path: string, note: string) => `- [${title}](${absoluteUrl(path)}): ${note}`;

  return `# ${PRODUCT_NAME}

> ${ONE_LINER}

${SUMMARY}

Status: ${STAGE.description}

Operated by ${COMPANY.operator}, ${COMPANY.country}. Contact: ${COMPANY.email}.

## Who it is for

${AUDIENCES.map((a) => `- ${a.name}: ${a.who} ${a.outcome}`).join('\n')}

## Available in the beta today

${available.map((f) => `- ${f.title}: ${f.description}`).join('\n')}

## Coming soon (not yet available)

${coming.map((f) => `- ${f.title}: ${f.description}`).join('\n')}

## What it does not do

- It does not file customs declarations; the trader's licensed customs broker or own customs system does.
- It does not book freight, move goods, or hold or move money for trades.
- Sanctions screening supports the user's own checks; it is not legal advice.

## Pricing

${PRICING_NOTE}

App plans (launch prices per company, users included, excluding local taxes):
${plans(APP_PLANS)}

API plans (launch prices, excluding local taxes):
${plans(API_PLANS)}

## Pages

${link('Home', '/', 'what Baalvion Trade is and how it works')}
${link('Product overview', '/platform', 'every feature with its status, security and limits')}
${link('For exporters and importers', '/exporters', 'exporters, importers and manufacturers in any country')}
${link('For customs brokers', '/customs-brokers', 'customs brokers and freight forwarders')}
${link('For developers', '/developers', 'the planned trade compliance API')}
${link('Pricing', '/pricing', 'free during beta; launch prices per company in US dollars')}
${link('FAQ', '/faq', 'all common questions and a glossary of export terms')}
${link('About', '/about', 'the company, principles and roadmap')}
${link('Contact', '/contact', 'reach the team')}

## Free trade-data guides (no account needed)

${link('Countries', '/countries', 'country trade profiles')}
${link('Ports', '/ports', 'seaports, airports and land border points')}
${link('Tariffs', '/tariffs', 'tariff explorer and import duty calculator')}
${link('Trade agreements', '/fta', 'free trade agreements and customs unions')}
${link('Customs authorities', '/authorities', 'government and customs authority directory')}
${link('Compare countries', '/compare', 'up to four markets side by side')}

## FAQ

${FAQ.map((f) => `### ${f.question}\n\n${f.answer}`).join('\n\n')}

## Glossary

${GLOSSARY.map((g) => `- ${g.question}: ${g.answer}`).join('\n')}
`;
}
