/**
 * @file src/content/site.ts
 * @description The single source of truth for what Baalvion Trade is, who it is
 * for, what works today and what is still coming. Public pages, the FAQ,
 * structured data (JSON-LD) and /llms.txt all read from here, so a claim is
 * changed in one place and every surface — including AI answer engines that
 * quote the site — stays consistent and truthful.
 *
 * Rule for editing: only mark a feature `available` once a beta customer can
 * use it end to end on trade.baalvion.com. Everything else is `coming`.
 */

export const PRODUCT_NAME = 'Baalvion Trade';

/** One sentence that answers "what is this website?" — reused verbatim everywhere. */
export const ONE_LINER =
  'Baalvion Trade is an export compliance and paperwork platform for Indian exporters and customs brokers: find the right HS code, screen buyers against sanctions lists, keep every export document with its shipment and follow each shipment in one place.';

/** A longer plain-language explanation for the home page, About, llms.txt and Organization schema. */
export const SUMMARY =
  'Exporting from India means juggling HS codes, duty and incentive rules, buyer checks, a stack of documents and updates from forwarders and customs brokers, usually across spreadsheets, email and WhatsApp. Baalvion Trade puts that work in one shared workspace. Exporters and their customs brokers (CHAs) work on the same shipment record, the platform checks it against official data and sanctions lists, and every step is recorded. Developers will be able to use the same checks through an API.';

export const STAGE = {
  label: 'Beta',
  description:
    'Baalvion Trade is in beta. You can create a free account today. Some features are still being built, and we are working closely with our first exporters and customs brokers before the full launch in early 2027. The trade-data guides on this site are free for everyone, no account needed.',
} as const;

export const COMPANY = {
  brand: 'Baalvion',
  operator: 'Baalvion Industries Private Limited',
  country: 'India',
  email: 'contact@baalvion.com',
} as const;

export type FeatureStatus = 'available' | 'coming';

export interface Feature {
  id: string;
  title: string;
  /** What it does, in the customer's words. */
  description: string;
  status: FeatureStatus;
  audiences: Array<'exporters' | 'brokers' | 'developers'>;
}

export const FEATURES: Feature[] = [
  {
    id: 'trade-data',
    title: 'Free trade-data guides',
    description:
      'Public, searchable profiles of 110 countries, 388 ports and entry points, customs authorities and trade agreements, so you can check a market before you quote.',
    status: 'available',
    audiences: ['exporters', 'brokers', 'developers'],
  },
  {
    id: 'hs-codes',
    title: 'HS code search and classification',
    description:
      'Search the Harmonized System by product description or code and get suggested classifications with the reasoning shown, so you can confirm the right code before filing.',
    status: 'available',
    audiences: ['exporters', 'brokers', 'developers'],
  },
  {
    id: 'screening',
    title: 'Buyer and party screening',
    description:
      'Check buyers, consignees and banks against the US OFAC, United Nations and European Union sanctions lists, which we import from the official sources. Each result is saved with the shipment for your records.',
    status: 'available',
    audiences: ['exporters', 'brokers', 'developers'],
  },
  {
    id: 'shipment-workspace',
    title: 'Shipment workspace',
    description:
      'One record per shipment with its parties, goods, documents and status, visible to your team and the customs broker you invite to your account, instead of being spread across email threads.',
    status: 'available',
    audiences: ['exporters', 'brokers'],
  },
  {
    id: 'documents',
    title: 'Document checklist and storage',
    description:
      'Keep the commercial invoice, packing list, certificate of origin, bill of lading, shipping bill and insurance and inspection certificates against the shipment they belong to, so you and your broker always work from the same copies.',
    status: 'available',
    audiences: ['exporters', 'brokers'],
  },
  {
    id: 'kyc',
    title: 'IEC, GSTIN and PAN verification',
    description:
      'Verify your Importer Exporter Code, GST registration and PAN when you sign up, so buyers and partners know who they are dealing with.',
    status: 'coming',
    audiences: ['exporters', 'brokers'],
  },
  {
    id: 'duty',
    title: 'Duty and export incentive estimates',
    description:
      'Estimate destination import duty and Indian export benefits such as RoDTEP and duty drawback for each product line before you price an order.',
    status: 'coming',
    audiences: ['exporters', 'brokers', 'developers'],
  },
  {
    id: 'doc-generation',
    title: 'Document generation and e-sign',
    description:
      'Fill in a shipment once and generate a matching invoice, packing list and other documents, with a checklist of what is still missing, then sign them electronically.',
    status: 'coming',
    audiences: ['exporters', 'brokers'],
  },
  {
    id: 'tracking',
    title: 'Live container tracking and alerts',
    description:
      'Follow containers with carrier data and get alerts on delays, missing documents and sanctions-list changes that affect your buyers.',
    status: 'coming',
    audiences: ['exporters', 'brokers'],
  },
  {
    id: 'broker-workspace',
    title: 'Multi-client workspace for brokers',
    description:
      'Customs brokers and freight forwarders manage every exporter client from one login, with each client’s data kept separate.',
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
  id: 'exporters' | 'brokers' | 'developers';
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
    id: 'exporters',
    path: '/exporters',
    name: 'Indian exporters',
    navLabel: 'For exporters',
    who: 'Manufacturers, merchant exporters and D2C brands shipping goods out of India, from first export to hundreds of shipments a year.',
    problem:
      'Wrong HS codes, unscreened buyers and missing documents cause held cargo, penalties and lost export benefits, and the information is spread across email, spreadsheets and your broker’s inbox.',
    outcome:
      'Every shipment in one place with the right code, a screened buyer and a complete document set, shared with your customs broker.',
  },
  {
    id: 'brokers',
    path: '/customs-brokers',
    name: 'Customs brokers and freight forwarders',
    navLabel: 'For customs brokers',
    who: 'Licensed customs brokers (CHAs) and freight forwarders who file and move shipments for many exporter clients.',
    problem:
      'You chase each client for the same documents on every shipment, re-key data into your own systems and carry the risk when a code or party is wrong.',
    outcome:
      'Clients upload into a shared shipment record, checks run before filing, and you see every client’s shipments from one login.',
  },
  {
    id: 'developers',
    path: '/developers',
    name: 'Developers and platforms',
    navLabel: 'For developers',
    who: 'Fintechs, NBFCs, marketplaces, ERP and logistics software teams that need trade compliance checks inside their own product.',
    problem:
      'Building HS classification, sanctions screening and duty logic in-house means sourcing and refreshing official data and maintaining it forever.',
    outcome: 'Call the same checks Baalvion Trade uses through a documented API instead of building and maintaining them.',
  },
];

/** The everyday flow, used for the "how it works" sections. */
export const HOW_IT_WORKS = [
  {
    title: 'Create the shipment',
    description: 'Add the buyer, destination and products once, and invite your team or customs broker to your company account.',
  },
  {
    title: 'Check it before it ships',
    description:
      'Confirm the HS code for each product and screen the buyer and other parties against sanctions lists. Results are saved with the shipment.',
  },
  {
    title: 'Complete the paperwork',
    description: 'Attach every document to the shipment so your broker has the same, current copies when filing.',
  },
  {
    title: 'Follow it to delivery',
    description: 'Update and see the status of every shipment and keep a full record for audits, banks and incentive claims.',
  },
] as const;

export interface Plan {
  name: string;
  /** Monthly price in rupees, excluding GST. null = custom. */
  priceInr: number | null;
  for: string;
  includes: string[];
}

/**
 * Planned prices for public launch. They are proposals that we are testing
 * during the beta and are shown with that label; beta users pay nothing.
 */
export const APP_PLANS: Plan[] = [
  { name: 'Free', priceInr: 0, for: 'Trying it out', includes: ['20 HS lookups a month', '10 party screenings a month', '2 shipments a month', 'Free trade-data guides'] },
  { name: 'Exporter', priceInr: 2999, for: 'Small exporters', includes: ['3 users', '25 shipments a month', 'Unlimited HS lookups', '200 screenings a month', 'All document types'] },
  { name: 'Exporter Pro', priceInr: 9999, for: 'Growing exporters', includes: ['10 users', '150 shipments a month', '1,000 screenings a month', 'E-sign and live tracking (when released)'] },
  { name: 'Broker', priceInr: 14999, for: 'Customs brokers and forwarders', includes: ['Up to 25 client companies', '300 shipments a month', 'Multi-client workspace'] },
  { name: 'Enterprise', priceInr: null, for: 'Large exporters', includes: ['Volume pricing', 'Service-level agreement', 'Single sign-on'] },
];

export const API_PLANS: Plan[] = [
  { name: 'Developer', priceInr: 0, for: 'Building and testing', includes: ['Sandbox with test data', '500 live calls a month'] },
  { name: 'Starter', priceInr: 4999, for: 'First integration in production', includes: ['10,000 calls a month'] },
  { name: 'Growth', priceInr: 19999, for: 'Scaling products', includes: ['100,000 calls a month'] },
];

export const PRICING_NOTE =
  'Beta users pay nothing. These are the prices we plan to charge after public launch; they exclude GST and may change based on what we learn in the beta. Annual plans will include two months free.';

export function formatInr(amount: number | null): string {
  if (amount === null) return 'Custom';
  if (amount === 0) return '₹0';
  return `₹${amount.toLocaleString('en-IN')}`;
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
      'It is built first for Indian exporters (manufacturers, merchant exporters and brands that sell abroad) and the customs brokers (CHAs) and freight forwarders who handle their shipments. Developers at fintechs, NBFCs, marketplaces and logistics software companies will be able to use the same checks through an API.',
  },
  {
    question: 'What can I do on Baalvion Trade today?',
    answer:
      'In the beta you can search and classify HS codes, screen buyers and other parties against the OFAC, UN and EU sanctions lists, keep each shipment’s parties, goods and documents in one shared record, and use the free country, port, customs-authority and trade-agreement guides. Duty and RoDTEP estimates, document generation, e-sign, live container tracking and the API are being built for public launch.',
  },
  {
    question: 'Is Baalvion Trade free?',
    answer:
      'Yes, during the beta. The public trade-data guides will stay free. After launch we plan a free plan with monthly limits and paid plans starting at ₹2,999 a month for exporters, plus GST. Final prices will be announced before anyone is charged.',
  },
  {
    question: 'How do I get access?',
    answer:
      'Create a free account from the Get started page; it takes a few minutes. The country, port, tariff and trade-agreement guides need no account at all.',
  },
  {
    question: 'What is an HS code and why does it matter?',
    answer:
      'An HS (Harmonized System) code is the international number that customs uses to identify a product. In India the shipping bill uses an 8-digit ITC-HS code. The code decides the duty your buyer pays, the export benefits you can claim, and whether a licence is needed, so a wrong code can mean held cargo, penalties or lost incentives.',
  },
  {
    question: 'Which sanctions lists does Baalvion screen against?',
    answer:
      'The US Treasury OFAC Specially Designated Nationals list, the United Nations Security Council consolidated list and the European Union consolidated financial sanctions list. We import them from the official publishers and save each result with the shipment. Screening helps you decide; it does not replace your own due diligence or legal advice.',
  },
  {
    question: 'Does Baalvion replace my customs broker (CHA)?',
    answer:
      'No. Your customs broker still files your shipping bill with Indian Customs. Baalvion gives you and your broker one shared, checked record of the shipment, so they get complete and correct information without the back-and-forth.',
  },
  {
    question: 'Does Baalvion file shipping bills on ICEGATE?',
    answer:
      'Not today. Filing stays with your licensed customs broker. We are focused on getting the data and documents right before filing.',
  },
  {
    question: 'Is my trade data safe?',
    answer:
      'Each company’s data is kept separate, every account signs in through Baalvion’s central sign-in with optional two-factor authentication, data is encrypted in transit, and actions are recorded in an audit log. We do not sell customer data. See the Trust page and Privacy Policy for details.',
  },
  {
    question: 'Is there an API?',
    answer:
      'An API for HS classification, party screening, duty estimates and document data is planned with a free sandbox and monthly plans from ₹4,999. Developers can register interest on the Developers page to get early access.',
  },
  {
    question: 'Who runs Baalvion Trade?',
    answer:
      'Baalvion Trade is built and operated by Baalvion Industries Private Limited, a company incorporated in India. You can reach the team at contact@baalvion.com.',
  },
];

/** Glossary terms used across pages. Helps first-time exporters and answer engines. */
export const GLOSSARY: Faq[] = [
  { question: 'IEC', answer: 'Importer Exporter Code, the 10-character registration from the DGFT that every Indian business needs to import or export.' },
  { question: 'CHA / customs broker', answer: 'A customs broker licensed by Indian Customs to file shipping bills and clear goods on an exporter’s behalf.' },
  { question: 'Shipping bill', answer: 'The export declaration filed with Indian Customs (through ICEGATE) for goods leaving the country.' },
  { question: 'RoDTEP', answer: 'Remission of Duties and Taxes on Exported Products, an Indian scheme that refunds embedded taxes to exporters as transferable credits.' },
  { question: 'Duty drawback', answer: 'A refund of customs duty paid on imported inputs that were used in exported goods.' },
  { question: 'Certificate of origin', answer: 'A document that certifies where goods were made, often needed to claim lower duty under a trade agreement.' },
];

export interface AudiencePage {
  audience: Audience['id'];
  title: string;
  metaDescription: string;
  keywords: string[];
  headline: string;
  intro: string;
  beforeAfter: Array<{ before: string; after: string }>;
  steps: ReadonlyArray<{ title: string; description: string }>;
  faqs: Faq[];
}

export const AUDIENCE_PAGES: Record<Audience['id'], AudiencePage> = {
  exporters: {
    audience: 'exporters',
    title: 'Export compliance software for Indian exporters',
    metaDescription:
      'Baalvion Trade helps Indian exporters confirm HS codes, screen buyers against OFAC, UN and EU sanctions lists and keep every export document with its shipment, shared with their customs broker. Free during beta.',
    keywords: ['export compliance India', 'HS code for export', 'export documents checklist', 'screen buyer sanctions', 'export management software India', 'first time exporter India'],
    headline: 'Export with the right code, a checked buyer and a complete file',
    intro:
      'Whether this is your first export or your five-hundredth, the same few things decide whether a shipment goes smoothly: the HS code, the buyer and the documents. Baalvion Trade gives you one place to get each of them right and keep a record your bank, your broker and any auditor can rely on.',
    beforeAfter: [
      {
        before: 'You reuse the HS code from an old invoice or wait for your broker to tell you.',
        after: 'Search and confirm the HS code for each product yourself, with the reasoning shown.',
      },
      {
        before: 'New buyers are rarely checked against sanctions lists.',
        after: 'Screen every buyer, consignee and bank against the OFAC, UN and EU lists and keep the result with the shipment.',
      },
      {
        before: 'Invoices, packing lists and certificates sit in email and WhatsApp, and your broker asks for them again.',
        after: 'Every document is attached to its shipment, and the customs broker you invite sees the same copies.',
      },
      {
        before: 'Nobody can quickly say where a shipment is or what is still missing.',
        after: 'One list of every shipment and its status for your whole team.',
      },
    ],
    steps: [
      { title: 'Create your free account', description: 'Sign up with your company details and invite your team.' },
      { title: 'Add a shipment', description: 'Enter the buyer, destination and products for your next order.' },
      { title: 'Run the checks', description: 'Confirm HS codes and screen the parties before you commit to the order.' },
      { title: 'Share with your broker', description: 'Attach the documents and invite your customs broker to file.' },
    ],
    faqs: [
      {
        question: 'Do I need an IEC to use Baalvion Trade?',
        answer:
          'You need an Importer Exporter Code (IEC) from the DGFT to export goods from India, but not to create a Baalvion Trade account. You can research markets, look up HS codes and screen buyers while your IEC is being issued. Verifying your IEC, GSTIN and PAN inside the platform is coming soon.',
      },
      {
        question: 'Is Baalvion Trade useful for a first-time exporter?',
        answer:
          'Yes. The free country, port, tariff and trade-agreement guides help you research a market, HS code search helps you describe your product the way customs does, and the shipment workspace shows which documents an export normally needs. Your customs broker still files the shipping bill.',
      },
      {
        question: 'Can my customs broker see my shipments?',
        answer:
          'Yes, if you invite them to your company account. They then see the same shipments and documents as your team. A dedicated workspace where brokers manage many exporter clients from one login is coming soon.',
      },
      {
        question: 'Will Baalvion Trade calculate RoDTEP and duty drawback?',
        answer:
          'Not yet. Estimates of destination import duty, RoDTEP and duty drawback for each product line are being built and will be released before the full launch in early 2027.',
      },
      {
        question: 'Which documents can I keep for a shipment?',
        answer:
          'The commercial invoice, packing list, certificate of origin, bill of lading, shipping bill or customs declaration, insurance certificate, inspection certificate, letter of credit and purchase order.',
      },
    ],
  },
  brokers: {
    audience: 'brokers',
    title: 'Software for customs brokers (CHAs) and freight forwarders',
    metaDescription:
      'Baalvion Trade gives customs brokers and freight forwarders in India one shared, checked shipment record with each exporter client: confirmed HS codes, screened parties and every document in one place before filing.',
    keywords: ['customs broker software India', 'CHA software', 'freight forwarder software India', 'export documentation for CHA', 'customs house agent software'],
    headline: 'Stop chasing clients for the same documents on every shipment',
    intro:
      'Customs brokers carry the risk when an exporter’s HS code, party details or documents are wrong, yet most of the information still arrives by email and WhatsApp. Baalvion Trade gives you and each client one shared shipment record, checked before you file.',
    beforeAfter: [
      {
        before: 'Each client sends documents in a different format, by email or WhatsApp, often incomplete.',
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
      { title: 'Join your client', description: 'Your exporter client invites you to their company account on Baalvion Trade.' },
      { title: 'Review a checked file', description: 'See the HS codes, screening results and documents on each shipment.' },
      { title: 'File as usual', description: 'File the shipping bill through your normal ICEGATE process.' },
    ],
    faqs: [
      {
        question: 'Does Baalvion Trade file shipping bills on ICEGATE?',
        answer:
          'No. You keep filing through your own ICEGATE process. Baalvion Trade makes sure the information you receive from the exporter is complete and checked before you file.',
      },
      {
        question: 'Can I manage many exporter clients?',
        answer:
          'Today each exporter invites you to their own company account. A multi-client workspace, where you see every client’s shipments from one login with each client’s data kept separate, is coming soon and will be part of the Broker plan.',
      },
      {
        question: 'What will the Broker plan cost?',
        answer:
          'Baalvion Trade is free during the beta. After launch we plan a Broker plan at ₹14,999 a month plus GST for up to 25 client companies and 300 shipments a month. Prices will be confirmed before anyone is charged.',
      },
      {
        question: 'Can I recommend Baalvion Trade to my clients?',
        answer: 'Yes. Your clients can create a free account and invite you. Contact us if you would like to bring several clients on board together.',
      },
    ],
  },
  developers: {
    audience: 'developers',
    title: 'Trade compliance API for HS codes, sanctions screening and duty',
    metaDescription:
      'The Baalvion Trade API will let fintechs, NBFCs, marketplaces and logistics software call HS classification, OFAC, UN and EU party screening, duty estimates and document data over REST. Register for early access.',
    keywords: ['HS code API', 'sanctions screening API', 'trade compliance API', 'export compliance API India', 'duty calculation API', 'party screening API'],
    headline: 'Trade compliance checks for your product, through one API',
    intro:
      'If you lend to exporters, run a B2B marketplace or build ERP or logistics software, your customers need HS codes, screening and duty answers inside your product. The Baalvion Trade API will provide the same checks our app uses, so you do not have to source and maintain official data yourself.',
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
          'HS code search and classification, party screening against the OFAC, UN and EU sanctions lists, destination duty estimates and structured document data.',
      },
      {
        question: 'How much will the API cost?',
        answer:
          'We plan a free Developer plan with a sandbox and 500 live calls a month, Starter at ₹4,999 a month for 10,000 calls and Growth at ₹19,999 a month for 100,000 calls, plus GST. Prices will be confirmed before launch.',
      },
      {
        question: 'How will authentication work?',
        answer: 'With API keys issued per environment, sent over HTTPS, with rate limits and usage shown per key.',
      },
    ],
  },
};
