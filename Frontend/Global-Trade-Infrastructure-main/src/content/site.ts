/**
 * @file src/content/site.ts
 * @description The single source of truth for what Baalvion Trade is, who it is
 * for, what works today and what is still coming. Public pages, the FAQ,
 * structured data (JSON-LD) and /llms.txt all read from here, so a claim is
 * changed in one place and every surface — including AI answer engines that
 * quote the site — stays consistent and truthful.
 *
 * Positioning: a global product for trade between any two countries. Country-
 * specific rules (for example India's export incentives) are "country packs",
 * not the headline.
 *
 * Rule for editing: only mark a feature `available` once a beta customer can
 * use it end to end on trade.baalvion.com. Everything else is `coming`.
 */

export const PRODUCT_NAME = 'Baalvion Trade';

/** One sentence that answers "what is this website?" — reused verbatim everywhere. */
export const ONE_LINER =
  'Baalvion Trade is a trade compliance and paperwork platform for exporters, importers and customs brokers in any country: find the right HS code, screen buyers and suppliers against sanctions lists, keep every trade document with its shipment and follow each shipment in one place.';

/** A longer plain-language explanation for the home page, About, llms.txt and Organization schema. */
export const SUMMARY =
  'Every international shipment depends on the same few things: the right product code, a buyer or supplier you are allowed to trade with, a complete set of documents and everyone working from the same information. Today that work is spread across government websites, spreadsheets, email and chat. Baalvion Trade puts it in one workspace that exporters, importers and their customs brokers share. The platform checks each shipment against official data and sanctions lists and records every step. Developers will be able to use the same checks through an API.';

export const STAGE = {
  label: 'Beta',
  description:
    'Baalvion Trade is in beta and free to use while it is. You can create an account today. Some features are still being built, and we are working closely with our first customers before the full launch in early 2027. The trade-data guides on this site are free for everyone, no account needed.',
} as const;

export const COMPANY = {
  brand: 'Baalvion',
  operator: 'Baalvion Industries Private Limited',
  country: 'India',
  email: 'contact@baalvion.com',
} as const;

export type FeatureStatus = 'available' | 'coming';
export type AudienceId = 'traders' | 'brokers' | 'developers';

export interface Feature {
  id: string;
  title: string;
  /** What it does, in the customer's words. */
  description: string;
  status: FeatureStatus;
  audiences: AudienceId[];
}

export const FEATURES: Feature[] = [
  {
    id: 'trade-data',
    title: 'Free trade-data guides',
    description:
      'Public, searchable profiles of 110 countries, 388 ports and entry points, customs authorities and trade agreements, so you can check a market before you quote.',
    status: 'available',
    audiences: ['traders', 'brokers', 'developers'],
  },
  {
    id: 'hs-codes',
    title: 'HS code search and classification',
    description:
      'Search the international Harmonized System by product description or code and get suggested classifications with the reasoning shown, so you can confirm the right code before you file.',
    status: 'available',
    audiences: ['traders', 'brokers', 'developers'],
  },
  {
    id: 'screening',
    title: 'Buyer, supplier and party screening',
    description:
      'Check buyers, suppliers, consignees and banks against the US OFAC, United Nations and European Union sanctions lists, which we import from the official sources. Each result is saved with the shipment for your records.',
    status: 'available',
    audiences: ['traders', 'brokers', 'developers'],
  },
  {
    id: 'shipment-workspace',
    title: 'Shipment workspace',
    description:
      'One record per shipment with its parties, goods, documents and status, visible to your team and the customs broker or forwarder you invite, instead of being spread across email threads.',
    status: 'available',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'documents',
    title: 'Document storage',
    description:
      'Keep the commercial invoice, packing list, certificate of origin, bill of lading, customs declaration and insurance and inspection certificates against the shipment they belong to, so everyone works from the same copies.',
    status: 'available',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'one-search',
    title: 'One-search trade answers',
    description:
      'Type a product, a route and a buyer or supplier and see it all on one screen: likely HS codes from the full HS 2022 list, a sanctions check, restricted-goods rules and licences, the trade agreements that cover the route, the destination customs authority, a company-register check of the buyer or supplier in the global LEI index, and import duty and VAT read live from the official UK and US tariffs. Duty for other destinations and document lists are being added.',
    status: 'available',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'duty',
    title: 'Duty, tax and landed-cost estimates',
    description:
      'Estimate import duty and taxes at the destination, the saving from a trade agreement and the full landed cost before you price an order, plus export incentives where a country offers them, such as India’s RoDTEP and duty drawback. Duty rates for imports into the United Kingdom and the United States are already shown in one search, read live from the official tariffs.',
    status: 'coming',
    audiences: ['traders', 'brokers', 'developers'],
  },
  {
    id: 'doc-generation',
    title: 'Document generation and e-sign',
    description:
      'Fill in a shipment once and generate a matching invoice, packing list and other documents, with a checklist of what is still missing, then sign them electronically.',
    status: 'coming',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'tracking',
    title: 'Live container tracking and alerts',
    description:
      'Follow containers with carrier data and get alerts on delays, missing documents and sanctions-list changes that affect your buyers and suppliers.',
    status: 'coming',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'kyc',
    title: 'Company verification',
    description:
      'Verify company registrations at sign-up, starting with India’s IEC, GSTIN and PAN, so buyers, suppliers and partners know who they are dealing with. One search already looks a buyer or supplier up in the global LEI register.',
    status: 'coming',
    audiences: ['traders', 'brokers'],
  },
  {
    id: 'broker-workspace',
    title: 'Multi-client workspace for brokers and forwarders',
    description: 'Customs brokers and freight forwarders manage every client from one login, with each client’s data kept separate.',
    status: 'coming',
    audiences: ['brokers'],
  },
  {
    id: 'api',
    title: 'Trade compliance API',
    description:
      'HS classification, party screening, duty estimates and document data over a REST API with keys, a sandbox and usage-based plans.',
    status: 'coming',
    audiences: ['developers'],
  },
];

export interface Audience {
  id: AudienceId;
  path: string;
  name: string;
  /** Short label used in navigation. */
  navLabel: string;
  who: string;
  problem: string;
  outcome: string;
}

export const AUDIENCES: Audience[] = [
  {
    id: 'traders',
    path: '/exporters',
    name: 'Exporters and importers',
    navLabel: 'For exporters and importers',
    who: 'Manufacturers, trading companies and brands that buy or sell goods across borders, from a first shipment to thousands a year.',
    problem:
      'Wrong product codes, unchecked counterparties and missing documents cause held cargo, fines, unexpected duty and lost trade-agreement savings, and the information is spread across email, spreadsheets and your broker’s inbox.',
    outcome:
      'Every shipment in one place with the right code, a screened counterparty and a complete document set, shared with your customs broker or forwarder.',
  },
  {
    id: 'brokers',
    path: '/customs-brokers',
    name: 'Customs brokers and freight forwarders',
    navLabel: 'For customs brokers',
    who: 'Licensed customs brokers and freight forwarders who clear and move shipments for many client companies.',
    problem:
      'You chase each client for the same documents on every shipment, re-key data into your own systems and carry the risk when a code or party is wrong.',
    outcome:
      'Clients put their information into a shared shipment record, checks run before you file, and you see every client’s shipments from one login.',
  },
  {
    id: 'developers',
    path: '/developers',
    name: 'Developers and platforms',
    navLabel: 'For developers',
    who: 'Fintechs, trade-finance lenders, marketplaces, ERP and logistics software teams that need trade compliance checks inside their own product.',
    problem:
      'Building HS classification, sanctions screening and duty logic in-house means sourcing and refreshing official data from many countries and maintaining it forever.',
    outcome: 'Call the same checks Baalvion Trade uses through a documented API instead of building and maintaining them.',
  },
];

/** The everyday flow, used for the "how it works" sections. */
export const HOW_IT_WORKS = [
  {
    title: 'Create the shipment',
    description: 'Add the counterparty, route and products once, and invite your team or customs broker to your company account.',
  },
  {
    title: 'Check it before it ships',
    description:
      'Confirm the HS code for each product and screen the buyer, supplier and other parties against sanctions lists. Results are saved with the shipment.',
  },
  {
    title: 'Complete the paperwork',
    description: 'Attach every document to the shipment so your broker has the same, current copies when filing.',
  },
  {
    title: 'Follow it to delivery',
    description: 'Update and see the status of every shipment and keep a full record for audits, banks and customs.',
  },
] as const;

export interface Plan {
  name: string;
  /** Price in US dollars, excluding tax. null = custom. */
  priceUsd: number | null;
  period: 'year' | 'month';
  /** Shown before the price, e.g. "From". */
  prefix?: string;
  for: string;
  includes: string[];
}

/**
 * Launch pricing, per company with users included. During the beta nobody is
 * charged; the page labels these as launch prices.
 */
export const APP_PLANS: Plan[] = [
  {
    name: 'Free',
    priceUsd: 0,
    period: 'year',
    for: 'Trying it out',
    includes: ['1 user', '20 HS lookups a month', '10 party screenings a month', '2 shipments a month', 'Free trade-data guides'],
  },
  {
    name: 'Starter',
    priceUsd: 2500,
    period: 'year',
    for: 'Small trading companies',
    includes: ['Up to 5 users', '50 shipments a month', 'Unlimited HS lookups', '500 screenings a month', 'All document types', 'Invite your customs broker free'],
  },
  {
    name: 'Business',
    priceUsd: 6000,
    period: 'year',
    for: 'Growing exporters and importers',
    includes: ['Up to 15 users', '300 shipments a month', '3,000 screenings a month', 'Brokers and forwarders join free', 'E-sign and live tracking when released', 'Priority support'],
  },
  {
    name: 'Enterprise',
    priceUsd: 15000,
    period: 'year',
    prefix: 'From',
    for: 'Large and multi-country businesses',
    includes: ['Unlimited users', 'Volume pricing', 'Service-level agreement', 'Single sign-on', 'Dedicated onboarding'],
  },
];

export const API_PLANS: Plan[] = [
  { name: 'Developer', priceUsd: 0, period: 'month', for: 'Building and testing', includes: ['Sandbox with test data', '500 live calls a month'] },
  { name: 'Starter', priceUsd: 199, period: 'month', for: 'First integration in production', includes: ['10,000 calls a month'] },
  { name: 'Growth', priceUsd: 799, period: 'month', for: 'Scaling products', includes: ['100,000 calls a month'] },
];

export const PRICING_NOTE =
  'Everything is free during the beta. These are our launch prices in US dollars, per company with users included and excluding local taxes. Beta customers will be offered founding-customer pricing before anything is charged. Customers in India can pay in rupees with a GST invoice.';

export function formatPrice(plan: Pick<Plan, 'priceUsd'>): string {
  if (plan.priceUsd === null) return 'Custom';
  return `$${plan.priceUsd.toLocaleString('en-US')}`;
}

export interface Faq {
  question: string;
  answer: string;
}

/** Questions real visitors (and AI assistants on their behalf) ask. Answers are self-contained. */
export const FAQ: Faq[] = [
  {
    question: 'What is Baalvion Trade?',
    answer: ONE_LINER,
  },
  {
    question: 'Who is Baalvion Trade for?',
    answer:
      'Exporters and importers of any size, the customs brokers and freight forwarders who handle their shipments, and developers at fintechs, lenders, marketplaces and logistics software companies who will be able to use the same checks through an API.',
  },
  {
    question: 'Which countries does it work for?',
    answer:
      'Trade between any two countries. HS code search and sanctions screening work for every route, and the free guides cover 110 countries. Country-specific rules, such as export incentives and local registrations, are added as country packs, starting with India.',
  },
  {
    question: 'What can I do on Baalvion Trade today?',
    answer:
      'In the beta you can search and classify HS codes, screen buyers, suppliers and other parties against the OFAC, UN and EU sanctions lists, keep each shipment’s parties, goods and documents in one shared record, use one search to see a product’s code, sanctions check, restrictions, trade agreements and a buyer’s or supplier’s LEI register entry for a route on one screen, with import duty and VAT for the United Kingdom and the United States, and use the free country, port, customs-authority and trade-agreement guides. Duty for other destinations, landed-cost estimates, route document lists, document generation, e-sign, live tracking and the API are being built for the full launch.',
  },
  {
    question: 'How much does Baalvion Trade cost?',
    answer:
      'It is free during the beta. At launch, plans are priced per company with users included: Starter is $2,500 a year for up to 5 users, Business is $6,000 a year for up to 15 users, and Enterprise starts at $15,000 a year. A free plan with monthly limits stays available. Prices exclude local taxes.',
  },
  {
    question: 'How do I get access?',
    answer:
      'Create a free account from the Get started page; it takes a few minutes. The country, port, tariff and trade-agreement guides need no account at all.',
  },
  {
    question: 'What is an HS code and why does it matter?',
    answer:
      'An HS (Harmonized System) code is the international number customs uses to identify a product. The first six digits are the same in every country; countries add more digits for their own tariffs, such as India’s 8-digit ITC-HS, the EU’s 8-digit CN and the US 10-digit HTS. The code decides the duty paid, whether a licence is needed and which trade-agreement savings apply, so a wrong code can mean held cargo, fines or overpaid duty.',
  },
  {
    question: 'Which sanctions lists does Baalvion screen against?',
    answer:
      'The US Treasury OFAC Specially Designated Nationals list, the United Nations Security Council consolidated list and the European Union consolidated financial sanctions list. We import them from the official publishers and save each result with the shipment. Screening helps you decide; it does not replace your own due diligence or legal advice.',
  },
  {
    question: 'Does Baalvion replace my customs broker?',
    answer:
      'No. Your customs broker still files your declarations with customs. Baalvion Trade gives you and your broker one shared, checked record of the shipment, so they get complete and correct information without the back-and-forth.',
  },
  {
    question: 'Does Baalvion file customs declarations?',
    answer:
      'Not today. Filing stays with your licensed customs broker or your own customs system, such as ICEGATE in India, ACE in the United States or CDS in the United Kingdom. We focus on getting the data and documents right before filing.',
  },
  {
    question: 'Is my trade data safe?',
    answer:
      'Each company’s data is kept separate, every account signs in through Baalvion’s central sign-in with optional two-factor authentication, data is encrypted in transit, trade documents are encrypted at rest, and actions are recorded in an audit log. We do not sell customer data. See the Trust page and Privacy Policy for details.',
  },
  {
    question: 'Is there an API?',
    answer:
      'An API for HS classification, party screening, duty estimates and document data is planned, with a free sandbox and paid plans from $199 a month. Developers can register on the Developers page for early access.',
  },
  {
    question: 'Who runs Baalvion Trade?',
    answer:
      'Baalvion Trade is built and operated by Baalvion Industries Private Limited, a company incorporated in India that serves customers worldwide. You can reach the team at contact@baalvion.com.',
  },
];

/** Glossary terms used across pages. Helps first-time traders and answer engines. */
export const GLOSSARY: Faq[] = [
  { question: 'HS code', answer: 'The Harmonized System number customs uses worldwide to identify a product; the first six digits are international.' },
  { question: 'Customs broker', answer: 'A licensed agent who files customs declarations and clears goods on a trader’s behalf (called a CHA in India).' },
  { question: 'Customs declaration', answer: 'The filing that tells customs what is crossing the border, such as the shipping bill in India or the entry in the United States.' },
  { question: 'Certificate of origin', answer: 'A document that certifies where goods were made, often needed to claim lower duty under a trade agreement.' },
  { question: 'Sanctions screening', answer: 'Checking a company or person against government lists of parties you are not allowed to trade with.' },
  { question: 'Landed cost', answer: 'The full cost of goods at their destination: price, freight, insurance, duty, taxes and fees.' },
  { question: 'Incoterms', answer: 'Standard trade terms, such as FOB or CIF, that say who pays for and is responsible for goods at each stage of the journey.' },
  { question: 'IEC (India)', answer: 'Importer Exporter Code, the registration from India’s DGFT that every Indian business needs to import or export.' },
  { question: 'RoDTEP (India)', answer: 'Remission of Duties and Taxes on Exported Products, an Indian scheme that refunds embedded taxes to exporters as credits.' },
  { question: 'Duty drawback', answer: 'A refund of customs duty paid on imported inputs that were used in exported goods.' },
];

export interface AudiencePage {
  audience: AudienceId;
  title: string;
  metaDescription: string;
  keywords: string[];
  headline: string;
  intro: string;
  beforeAfter: Array<{ before: string; after: string }>;
  steps: ReadonlyArray<{ title: string; description: string }>;
  faqs: Faq[];
}

export const AUDIENCE_PAGES: Record<AudienceId, AudiencePage> = {
  traders: {
    audience: 'traders',
    title: 'Trade compliance software for exporters and importers',
    metaDescription:
      'Baalvion Trade helps exporters and importers in any country confirm HS codes, screen buyers and suppliers against OFAC, UN and EU sanctions lists and keep every trade document with its shipment, shared with their customs broker. Free during beta.',
    keywords: ['trade compliance software', 'export compliance software', 'import compliance software', 'HS code lookup', 'supplier sanctions screening', 'export documents software'],
    headline: 'Ship with the right code, a checked counterparty and a complete file',
    intro:
      'Whether you export, import or both, the same few things decide whether a shipment goes smoothly: the product code, the company on the other side and the documents. Baalvion Trade gives you one place to get each of them right and keep a record your bank, your broker and any auditor can rely on.',
    beforeAfter: [
      {
        before: 'You reuse the HS code from an old invoice or wait for your broker to tell you.',
        after: 'Search and confirm the HS code for each product yourself, with the reasoning shown.',
      },
      {
        before: 'New buyers and suppliers are rarely checked against sanctions lists.',
        after: 'Screen every buyer, supplier, consignee and bank against the OFAC, UN and EU lists and keep the result with the shipment.',
      },
      {
        before: 'Invoices, packing lists and certificates sit in email and chat, and your broker asks for them again.',
        after: 'Every document is attached to its shipment, and the customs broker you invite sees the same copies.',
      },
      {
        before: 'Nobody can quickly say where a shipment is or what is still missing.',
        after: 'One list of every shipment and its status for your whole team.',
      },
    ],
    steps: [
      { title: 'Create your free account', description: 'Sign up with your company details and invite your team.' },
      { title: 'Add a shipment', description: 'Enter the counterparty, route and products for your next order.' },
      { title: 'Run the checks', description: 'Confirm HS codes and screen the parties before you commit to the order.' },
      { title: 'Share with your broker', description: 'Attach the documents and invite your customs broker or forwarder.' },
    ],
    faqs: [
      {
        question: 'Does it work for imports as well as exports?',
        answer:
          'Yes. HS codes, sanctions screening, the shipment workspace and document storage work the same whichever direction the goods move. Duty rates for imports into the United Kingdom and the United States are available now; other destinations and landed cost are coming soon.',
      },
      {
        question: 'Is Baalvion Trade useful for a first shipment?',
        answer:
          'Yes. The free country, port, tariff and trade-agreement guides help you research a market, HS code search helps you describe your product the way customs does, and the shipment workspace shows which documents a shipment normally needs. Your customs broker still files the declaration.',
      },
      {
        question: 'Can my customs broker see my shipments?',
        answer:
          'Yes, if you invite them to your company account, at no extra cost. They then see the same shipments and documents as your team. A dedicated workspace where brokers manage many clients from one login is coming soon.',
      },
      {
        question: 'Will Baalvion Trade calculate duty and landed cost?',
        answer:
          'Partly. One search already shows the official duty and VAT for imports into the United Kingdom and the United States. Duty and tax for other destinations, trade-agreement savings, landed cost and export incentives where a country offers them (starting with India’s RoDTEP and duty drawback) are being built for the full launch in early 2027.',
      },
      {
        question: 'Which documents can I keep for a shipment?',
        answer:
          'The commercial invoice, packing list, certificate of origin, bill of lading, customs declaration, insurance certificate, inspection certificate, letter of credit and purchase order.',
      },
    ],
  },
  brokers: {
    audience: 'brokers',
    title: 'Software for customs brokers and freight forwarders',
    metaDescription:
      'Baalvion Trade gives customs brokers and freight forwarders one shared, checked shipment record with each client: confirmed HS codes, screened parties and every document in one place before filing.',
    keywords: ['customs broker software', 'freight forwarder software', 'customs brokerage document management', 'CHA software', 'client document collection for customs'],
    headline: 'Stop chasing clients for the same documents on every shipment',
    intro:
      'Customs brokers carry the risk when a client’s product code, party details or documents are wrong, yet most of the information still arrives by email and chat. Baalvion Trade gives you and each client one shared shipment record, checked before you file.',
    beforeAfter: [
      {
        before: 'Each client sends documents in a different format, by email or chat, often incomplete.',
        after: 'Clients attach documents to the shipment record you can both see.',
      },
      {
        before: 'You find a wrong HS code or an unscreened party at the last minute.',
        after: 'HS codes are confirmed and parties screened against OFAC, UN and EU lists before the file reaches you.',
      },
      {
        before: 'You re-key client data from PDFs into your own systems.',
        after: 'The data is structured once in the shipment record, ready to use.',
      },
      {
        before: 'Each client has their own spreadsheet and status updates go by phone.',
        after: 'Every client’s shipments in one view from one login (coming soon).',
      },
    ],
    steps: [
      { title: 'Create your account', description: 'Sign up as a broker or forwarder company.' },
      { title: 'Join your client', description: 'Your client invites you to their company account on Baalvion Trade, free of charge.' },
      { title: 'Review a checked file', description: 'See the HS codes, screening results and documents on each shipment.' },
      { title: 'File as usual', description: 'File the declaration through your normal customs system.' },
    ],
    faqs: [
      {
        question: 'Does Baalvion Trade file declarations with customs?',
        answer:
          'No. You keep filing through your own customs system. Baalvion Trade makes sure the information you receive from your client is complete and checked before you file.',
      },
      {
        question: 'What does it cost a broker?',
        answer:
          'Nothing when a client invites you to their account: brokers and forwarders join paying customers free. A multi-client workspace, where you see every client’s shipments from one login, is coming soon with its own plan.',
      },
      {
        question: 'Can I manage many clients?',
        answer:
          'Today each client invites you to their own company account. The multi-client workspace, with each client’s data kept separate, is being built for the full launch.',
      },
      {
        question: 'Can I bring my clients on board?',
        answer: 'Yes. Your clients can create a free account and invite you. Contact us if you would like to bring several clients on board together.',
      },
    ],
  },
  developers: {
    audience: 'developers',
    title: 'Trade compliance API for HS codes, sanctions screening and duty',
    metaDescription:
      'The Baalvion Trade API will let fintechs, lenders, marketplaces and logistics software call HS classification, OFAC, UN and EU party screening, duty estimates and document data over REST. Register for early access.',
    keywords: ['HS code API', 'sanctions screening API', 'trade compliance API', 'duty calculation API', 'party screening API', 'landed cost API'],
    headline: 'Trade compliance checks for your product, through one API',
    intro:
      'If you finance trade, run a B2B marketplace or build ERP or logistics software, your customers need HS codes, screening and duty answers inside your product. The Baalvion Trade API will provide the same checks our app uses, so you do not have to source and maintain official data from many countries yourself.',
    beforeAfter: [
      {
        before: 'You license several data sets and write your own classification and matching logic.',
        after: 'One API for HS classification, party screening and duty estimates.',
      },
      {
        before: 'Sanctions lists change and someone has to refresh them.',
        after: 'We import the OFAC, UN and EU lists from the official publishers so your checks use current data.',
      },
      {
        before: 'Compliance results are hard to explain to customers or auditors.',
        after: 'Each response includes the reasons and data behind the result.',
      },
    ],
    steps: [
      { title: 'Register interest', description: 'Tell us your use case and expected volume.' },
      { title: 'Get sandbox keys', description: 'Build against test data at no cost.' },
      { title: 'Go live', description: 'Switch to live keys on a monthly plan sized to your calls.' },
      { title: 'Watch usage', description: 'See calls and limits per key in your dashboard.' },
    ],
    faqs: [
      {
        question: 'Is the Baalvion Trade API available now?',
        answer:
          'Not yet. The public API, with keys, a sandbox and usage-based plans, is being built for the full launch in early 2027. Register interest through the contact page and we will invite you to early access.',
      },
      {
        question: 'What will the API cover?',
        answer:
          'HS code search and classification, party screening against the OFAC, UN and EU sanctions lists, duty and landed-cost estimates and structured document data.',
      },
      {
        question: 'How much will the API cost?',
        answer:
          'A free Developer plan with a sandbox and 500 live calls a month, Starter at $199 a month for 10,000 calls and Growth at $799 a month for 100,000 calls, excluding local taxes. Higher volumes are priced on request.',
      },
      {
        question: 'How will authentication work?',
        answer: 'With API keys issued per environment, sent over HTTPS, with rate limits and usage shown per key.',
      },
    ],
  },
};
