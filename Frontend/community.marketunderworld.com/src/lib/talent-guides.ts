// Guide content for the /jobs pages: nine work categories, the shared apply and safety steps, and the schema.org helpers.
// Everything here describes how this kind of work generally runs and how Hell Road handles applications.
// It states no pay rates, no counts of openings and no promises of work. Live openings are the posts under /locals.
import { TALENT_ROLES, type TalentCategorySlug, type TalentRole } from "@/data/talent-roles";
import { SITE } from "@/lib/clubs-seo";

export interface Faq { q: string; a: string }

export interface TalentCategory {
  slug: TalentCategorySlug;
  name: string;
  /** Page title without the site suffix, kept short so the full title stays under about 60 characters. */
  metaTitle: string;
  metaDescription: string;
  intro: string;
  involves: string[];
  whoCanApply: string[];
  prepare: string[];
  faqs: Faq[];
}

export const TALENT_CATEGORIES: TalentCategory[] = [
  {
    slug: "tv-film-ott-casting",
    name: "TV, Film & OTT Casting",
    metaTitle: "TV, Film & OTT Casting Jobs in Mumbai",
    metaDescription: "Acting roles for TV serials, films, web series and short films in Mumbai. See what each role asks for, who can apply and how to put yourself forward.",
    intro: "Television serials, films, web series and short films are cast through auditions and project briefs. These guides cover the kinds of acting work in Mumbai, what each one usually asks for, and how to put yourself forward.",
    involves: ["Auditions, often with a scene or lines sent in advance", "Look tests, readings and fittings before a shoot", "Shoot days that can run long, with call times set by the production", "Written terms covering dates, payment and how your performance may be used"],
    whoCanApply: ["Adults, unless a brief clearly states another age range and the consent that goes with it", "Beginners and experienced actors, depending on the brief", "People based in Mumbai or able to travel there for the shoot dates"],
    prepare: ["Recent, clear photographs: a close-up and a full-length shot", "A short introduction video, if you can record one", "Your languages, age range, training and past work, stated truthfully", "The dates you are available"],
    faqs: [
      { q: "Do I need acting experience?", a: "It depends on the brief. Background and some supporting roles often accept beginners, while lead roles usually ask for experience and clips. Each casting post states what it needs." },
      { q: "How long does a project last?", a: "From a single shoot day to a schedule of many weeks. The brief states the dates, so ask if anything is unclear before you accept." },
    ],
  },
  {
    slug: "youtube-digital-video",
    name: "YouTube & Digital Video",
    metaTitle: "YouTube & Digital Video Casting in Mumbai",
    metaDescription: "Acting, hosting and on-camera roles for YouTube and digital video in Mumbai. See what creators and brands ask for and how to apply.",
    intro: "YouTube channels, digital studios and brands cast performers, co-hosts, guests and models for online video. These guides explain what each role involves and how to apply through Hell Road.",
    involves: ["Short shoots, often several videos in one day", "Scripted or semi-scripted scenes, and sometimes unscripted conversation", "Agreed boundaries and safety rules before anything is filmed", "Written terms on credit, payment and where the video may be published"],
    whoCanApply: ["Adults, unless a brief clearly states another age range and the consent that goes with it", "Beginners and experienced performers, depending on the channel and the brief", "People who can reach the shoot location in Mumbai"],
    prepare: ["Recent, clear photographs and a short introduction video", "Links to any existing channel, reel or social profile you want considered", "Any content you are not willing to do, written down before you speak to anyone", "The dates you are available"],
    faqs: [
      { q: "Do I need my own channel or followers?", a: "Not for acting and hosting roles. Creator roles may ask for an audience, and the brief will say so." },
      { q: "Can I say no to part of a script?", a: "Yes. Agree what you will and will not do before filming, and get it in writing. A professional production will respect that." },
    ],
  },
  {
    slug: "fashion-commercial-modelling",
    name: "Fashion & Commercial Modelling",
    metaTitle: "Fashion & Commercial Modelling in Mumbai",
    metaDescription: "Fashion, commercial, catalogue and e-commerce modelling work in Mumbai. See what clients ask for, who can apply and how to apply through Hell Road.",
    intro: "Brands, studios and designers book models for fashion, catalogues, e-commerce, beauty and campaign work. These guides explain the main kinds of modelling in Mumbai and what each usually asks for.",
    involves: ["A shoot day with a stylist, make-up artist and photographer or film crew", "Several outfits or product looks, shot in sequence", "Clear terms on how the images may be used, for how long and where", "Payment terms agreed in writing before the shoot"],
    whoCanApply: ["Adults aged 18 or over for all modelling roles listed here", "Beginners and experienced models, depending on the brief", "People who can attend shoots in Mumbai"],
    prepare: ["Recent, natural photographs without heavy filters: a close-up, a half-length and a full-length shot", "Your accurate measurements and height", "Any existing portfolio or past campaign links", "The dates you are available"],
    faqs: [
      { q: "Do I need a professional portfolio?", a: "Not to apply. Clear, recent, unedited photographs are enough to start. A portfolio helps for fashion and campaign work." },
      { q: "What are the usage rights?", a: "They set where and for how long a client may use your images. They should be written in your agreement before the shoot, not decided afterwards." },
    ],
  },
  {
    slug: "travel-content-assignments",
    name: "Travel & Content Assignments",
    metaTitle: "Travel Content & Modelling Jobs in Mumbai",
    metaDescription: "Travel vlogging, travel photography and tourism promotion roles for people based in Mumbai. See what each asks for and how to apply.",
    intro: "Tourism boards, hotels and travel creators book people for location shoots and travel content. These guides cover the roles open to people based in Mumbai and what to settle before you travel.",
    involves: ["Shoots on location, sometimes away from Mumbai", "Changing weather, light and schedules", "Travel, stay and food arrangements, which must be written down before departure", "Clear terms on credit, payment and content use"],
    whoCanApply: ["Adults aged 18 or over", "People who are comfortable travelling for work and can give the dates", "Creators and models, depending on the brief"],
    prepare: ["Recent photographs and any travel content you have made", "Your passport and visa status, if international travel is possible", "Dates you are free, and any health or access needs the client should know about", "Emergency contact details you are happy to share with the team"],
    faqs: [
      { q: "Who pays for travel and accommodation?", a: "It varies by brief. Ask before you agree and have it written down, including who books, what is covered and what happens if a trip is cancelled." },
      { q: "Is it safe to travel for a shoot?", a: "Share the itinerary with someone you trust, confirm the client and crew in advance, and do not travel on promises you cannot see in writing." },
    ],
  },
  {
    slug: "weddings-parties-events",
    name: "Weddings, Parties & Events",
    metaTitle: "Wedding, Party & Event Hosting Jobs Mumbai",
    metaDescription: "Hosting, emcee, promotional and event modelling work for weddings, parties and brand events in Mumbai. See what each role asks for and how to apply.",
    intro: "Weddings, private parties, launches and festivals book hosts, entertainers and promotional staff. These guides cover the event roles in Mumbai and what to agree before the day.",
    involves: ["Working evenings, weekends or long event days", "A run-of-show or brief shared before the event", "Clear hours, travel arrangements and conduct rules", "Payment terms and the time they are due, agreed in writing"],
    whoCanApply: ["Adults aged 18 or over", "Roles marked 18+ are for adults only and follow the venue and the law that applies", "People who can reach Mumbai venues at the hours the event needs"],
    prepare: ["Recent photographs and, for hosts or performers, a short clip of you at work", "The languages you can host in", "Your availability on weekends and evenings", "Any equipment or music you bring yourself"],
    faqs: [
      { q: "Will I know the venue and hours beforehand?", a: "You should. A client should state the venue, call time, finish time and dress code before you accept, and any change should be agreed again." },
      { q: "What if a venue makes me uncomfortable?", a: "You can withdraw. Leave if conditions are unsafe or differ from the brief, and report it to the team." },
    ],
  },
  {
    slug: "advertising-brand-promotion",
    name: "Advertising & Brand Promotion",
    metaTitle: "Advertising & Brand Promotion Jobs in Mumbai",
    metaDescription: "Commercial acting, brand ambassador and promotional roles for advertising in Mumbai. See what brands ask for and how to apply through Hell Road.",
    intro: "Advertisers and brands cast actors, ambassadors and promoters for commercials, digital campaigns and on-ground activations. These guides cover each kind of advertising role in Mumbai and what to check before you agree.",
    involves: ["Auditions or look tests for a brand brief", "Shoots or activations on set dates", "Usage terms: which media, which territory and for how long your appearance may be used", "Disclosure rules for sponsored content, where they apply"],
    whoCanApply: ["Adults, unless a brief clearly states another age range and the consent that goes with it", "Beginners and experienced performers, depending on the campaign", "People who can attend in Mumbai"],
    prepare: ["Recent photographs and a short introduction video", "Past commercial or promotional work you are allowed to share", "Your availability, and any brand you cannot work with because of an existing contract", "Questions to ask about usage rights"],
    faqs: [
      { q: "What does 'usage' mean in a commercial?", a: "It is where and for how long the brand may use your image or performance, such as TV, digital or print, in India or abroad. Longer or wider use should carry different terms." },
      { q: "Can I work for competing brands?", a: "Sometimes a contract limits it. Read any exclusivity clause before you sign." },
    ],
  },
  {
    slug: "influencer-social-media",
    name: "Influencer & Social Media",
    metaTitle: "Influencer & UGC Creator Jobs in Mumbai",
    metaDescription: "Influencer, UGC and social media brand ambassador work for creators in Mumbai. See what brands ask for and how to apply through Hell Road.",
    intro: "Brands work with influencers, content creators and everyday people who make authentic product videos. These guides explain each kind of creator work in Mumbai and what brands usually need.",
    involves: ["A brief with deliverables, such as posts, reels or videos, and a deadline", "Content that follows the brand's guidelines and your own honest voice", "Clear disclosure that a post is sponsored", "Payment, usage and approval terms agreed before you start"],
    whoCanApply: ["Adults aged 18 or over", "Creators with an audience for influencer roles", "People without a large audience for UGC roles, where the brief asks for authentic content rather than reach"],
    prepare: ["Links to your profiles and your best recent content", "Accurate audience details, and no purchased followers", "Your rate expectations and the usage you will allow", "A clear idea of what you will not promote"],
    faqs: [
      { q: "Do I need a large following?", a: "Influencer roles ask for an audience. UGC roles often do not, because brands want authentic videos to use in their own channels." },
      { q: "Must I label sponsored posts?", a: "Yes. Advertising rules require clear disclosure of paid partnerships. A reputable brand will expect it." },
    ],
  },
  {
    slug: "hosting-performance",
    name: "Hosting & Performance",
    metaTitle: "Event Anchor, Host & Dance Jobs in Mumbai",
    metaDescription: "Event anchor, host, dance and live entertainment roles in Mumbai. See what organisers ask for, who can apply and how to apply through Hell Road.",
    intro: "Organisers book anchors, hosts, dancers and live performers for corporate events, shows and celebrations. These guides cover each hosting and performance role in Mumbai.",
    involves: ["Rehearsals or a sound check before the event", "A run-of-show, with cues set by the organiser", "Technical needs such as microphones, music and stage space", "Fees, travel and timings agreed in writing"],
    whoCanApply: ["Adults aged 18 or over", "Beginners and experienced performers, depending on the event", "People who can attend rehearsals and the event in Mumbai"],
    prepare: ["A short clip of you hosting or performing", "The languages and styles you work in", "Your technical requirements", "Dates and times you can commit to, including rehearsals"],
    faqs: [
      { q: "Do I need to bring my own equipment?", a: "Only if the brief says so. Ask what the venue provides, and agree who covers any extra equipment." },
      { q: "Will I be paid for rehearsals?", a: "That is for the organiser to decide. Ask before you accept, and have the answer written down." },
    ],
  },
  {
    slug: "specialist-casting-staffing",
    name: "Specialist Casting & Staffing",
    metaTitle: "Reality Show, Audience & Promoter Jobs Mumbai",
    metaDescription: "Reality show, TV audience, mystery shopper, role-play and promotional staff work in Mumbai. See what each asks for and how to apply through Hell Road.",
    intro: "Some work does not fit the usual casting categories: reality formats, studio audiences, mystery shopping, training role-play and on-ground promotion. These guides explain each one and what to check before you commit.",
    involves: ["Booking for a date or short engagement, often with a briefing beforehand", "Clear instructions on what you will and will not be asked to do", "Reading contracts carefully, especially for filmed formats", "Payment terms agreed in writing"],
    whoCanApply: ["Adults aged 18 or over", "Beginners are welcome for most of these roles, subject to the brief", "People who can attend in Mumbai on the set dates"],
    prepare: ["A recent photograph and a short introduction about yourself", "Relevant experience, even if informal", "Your availability for the dates in the brief", "Questions about filming, privacy and how your details are used"],
    faqs: [
      { q: "Are these roles open to beginners?", a: "Many are, because they rely on personality, punctuality and following instructions more than on training." },
      { q: "What should I check in a reality show contract?", a: "How long you are bound, how your footage and name may be used, what conduct is expected and what happens if you leave. If something is unclear, ask for it in writing." },
    ],
  },
];

export const HOW_TO_APPLY: { title: string; text: string }[] = [
  { title: "Create a free account", text: "Sign up on Hell Road. It is free, and applying to casting posts does not need a paid membership." },
  { title: "Find a live casting call", text: "Open the Locals page to see every casting call that is open today, with its dates, city and requirements." },
  { title: "Apply with your details", text: "Send the form with your name, age, WhatsApp number and country. The Hell Road team reviews each application and contacts you using the details you gave." },
];

export const SAFETY_RULES: string[] = [
  "Never pay a fee to be considered for a role, and be wary of anyone who guarantees you work.",
  "Get the dates, payment, usage rights and any travel arrangements in writing before you commit.",
  "Give written consent before any photography or filming, and know where it may be used.",
  "Meet in professional or public places, and tell someone you trust where you are going.",
  "Hell Road does not publish the contact details of people who post casting calls. Applications go through the team.",
];

export const categoryBySlug = (slug: string) => TALENT_CATEGORIES.find((c) => c.slug === slug);
export const roleBySlug = (slug: string) => TALENT_ROLES.find((r) => r.slug === slug);
export const rolesInCategory = (slug: TalentCategorySlug) => TALENT_ROLES.filter((r) => r.category === slug).sort((a, b) => a.rank - b.rank);
export const roleUrl = (r: TalentRole) => `/jobs/${r.slug}`;
export const categoryUrl = (c: { slug: string }) => `/jobs/category/${c.slug}`;

export function relatedRoles(role: TalentRole, limit = 6): TalentRole[] {
  const same = rolesInCategory(role.category).filter((r) => r.id !== role.id);
  return same.slice(0, limit);
}

export function roleFaqs(role: TalentRole, category: TalentCategory): Faq[] {
  const who = role.adultOnly
    ? "This role is for adults aged 18 or over only. The brief must be lawful, and you should give informed consent in writing before you accept."
    : "Each brief states the age range and other requirements. Confirm your eligibility in the brief, then agree consent, written terms, usage rights and payment before you work.";
  return [
    { q: `Is there a ${role.title} opening in Mumbai right now?`, a: "Openings change often. The Locals page lists every casting call that is open today. If nothing matches yet, check back, because new briefs are posted as clients send them." },
    { q: `Who can apply for ${role.title} roles?`, a: who },
    { q: "Does it cost anything to apply?", a: "No. Applying to a casting post on Hell Road is free with a free account. Never pay anyone for a guaranteed role." },
    { q: "How is the work booked and paid?", a: `${role.engagement}. The client sets the fee, and it should be agreed in writing, with the payment date, before work starts.` },
    ...category.faqs,
  ];
}

// ── Schema.org ────────────────────────────────────────────────────────────────

export function breadcrumbLd(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: `${SITE}${t.path}` })),
  };
}

export function faqLd(faqs: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function itemListLd(name: string, items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE}${it.path}` })),
  };
}

// WebPage, not JobPosting: these pages describe a kind of work and are not an offer of a specific job.
export function webPageLd(name: string, description: string, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name,
    description,
    url: `${SITE}${path}`,
    inLanguage: "en-IN",
    isPartOf: { "@type": "WebSite", name: "Hell Road", url: SITE },
    about: { "@type": "Place", name: "Mumbai, Maharashtra, India" },
  };
}
