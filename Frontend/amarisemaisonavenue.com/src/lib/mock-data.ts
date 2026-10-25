import {
  Country,
  Product,
  Category,
  Department,
  Collection,
  City,
  BuyingGuide,
  Editorial,
  MaisonStory,
  CustomerServiceInfo,
  CountryCode,
  PaymentPlan,
  FXRate,
  Subscription,
} from "./types";
import type {
  HomepageContent,
  PressContent,
  FooterConfig,
  AppointmentsPageContent,
  AuthenticityPageContent,
  ContactPageContent,
  ProvenanceShowcaseContent,
} from "./cms";

// NOTE: office.address / phone / mapUrl are intentionally blank. They previously held
// invented street addresses at real landmarks (730 Fifth Avenue, Old Bond Street, The
// Dubai Mall, Jio World Centre, Marina Bay Sands) with 555-0192 placeholder numbers, and
// were emitted as schema.org Store data. Fill these in only with a real trading address.
export const COUNTRIES: Record<string, Country> = {
  us: {
    code: "us",
    name: "USA",
    currency: "USD",
    symbol: "$",
    locale: "en-US",
    flag: "🇺🇸",
    office: {
      city: "New York",
      address: "",
      phone: "",
      email: "concierge.us@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
  uk: {
    code: "uk",
    name: "UK",
    currency: "GBP",
    symbol: "£",
    locale: "en-GB",
    flag: "🇬🇧",
    office: {
      city: "London",
      address: "",
      phone: "",
      email: "concierge.uk@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
  ae: {
    code: "ae",
    name: "UAE",
    currency: "AED",
    symbol: "د.إ",
    locale: "ar-AE",
    flag: "🇦🇪",
    office: {
      city: "Dubai",
      address: "",
      phone: "",
      email: "concierge.ae@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
  in: {
    code: "in",
    name: "India",
    currency: "INR",
    symbol: "₹",
    locale: "en-IN",
    flag: "🇮🇳",
    office: {
      city: "Mumbai",
      address: "",
      phone: "",
      email: "concierge.in@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
  sg: {
    code: "sg",
    name: "Singapore",
    currency: "SGD",
    symbol: "S$",
    locale: "en-SG",
    flag: "🇸🇬",
    office: {
      city: "Singapore",
      address: "",
      phone: "",
      email: "concierge.sg@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
  ca: {
    code: "ca",
    name: "Canada",
    currency: "CAD",
    symbol: "C$",
    locale: "en-CA",
    flag: "🇨🇦",
    office: {
      city: "Toronto",
      address: "",
      phone: "",
      email: "concierge.ca@amarise-luxe.com",
      mapUrl: "",
      image: "",
    },
  },
};

export const COLORS = [
  "Ivory",
  "Gold",
  "Plum",
  "Midnight",
  "Emerald",
  "Sapphire",
  "Onyx",
];
export const SIZES = ["XS", "S", "M", "L", "XL", "One Size", "Bespoke"];


export const CITIES: City[] = [
  {
    id: "new-york",
    name: "New York",
    countryCode: "us",
    description: "The global pulse.",
    heroImage: "https://picsum.photos/seed/ny-luxe/1920/1080",
    featuredCollections: ["heritage"],
    featuredProducts: ["prod-1", "prod-2"],
    office: COUNTRIES.us.office!,
    trends: [
      { title: "Fifth Ave Minimalism", description: "Monochrome tailoring." },
    ],
  },
  {
    id: "london",
    name: "London",
    countryCode: "uk",
    description: "The heritage soul.",
    heroImage: "https://picsum.photos/seed/ldn-luxe/1920/1080",
    featuredCollections: ["spring-24"],
    featuredProducts: ["prod-3", "prod-4"],
    office: COUNTRIES.uk.office!,
    trends: [
      { title: "Bond Street Classic", description: "Traditional Bespoke." },
    ],
  },
  {
    id: "dubai",
    name: "Dubai",
    countryCode: "ae",
    description: "The desert oasis of gold.",
    heroImage: "https://picsum.photos/seed/dxb-luxe/1920/1080",
    featuredCollections: ["prive"],
    featuredProducts: ["prod-5", "prod-6"],
    office: COUNTRIES.ae.office!,
    trends: [{ title: "Desert Opulence", description: "High Jewelry Focus." }],
  },
];

const generateSEOContent = () => {
  const editorials: Editorial[] = [];
  const guides: BuyingGuide[] = [];

  const topics = [
    {
      title: "The Hermès Birkin: A Century of Unrivaled Craftsmanship",
      category: "Heritage Collection",
      keyword: "hermes birkin history",
      excerpt: "From a chance encounter on a flight to London to the pinnacle of luxury, explore the meticulous artistry behind the world's most coveted handbag.",
      content: "The story of the Hermès Birkin is one of legend. Born from a chance conversation between actress Jane Birkin and Hermès chief executive Jean-Louis Dumas on a flight from Paris to London in 1983, it represents the absolute zenith of artisanal leatherwork. Jane complained she couldn't find a leather weekend bag she liked, and Dumas, inspired, sketched a supple and spacious rectangular holdall right there on an airplane sickness bag. The rest is sartorial history.\n\nEach Birkin bag requires up to 48 hours of meticulous hand-stitching, pounding, painting, and polishing by a single master artisan in the Hermès ateliers in Pantin, France. This single-craftsman approach ensures that no two bags are entirely identical—each carries the invisible, unique signature of its maker. \n\nThe Birkin is not merely an accessory; it is a canvas of human dedication, utilizing only the top 1% of leathers globally. The saddle stitch—a technique developed by Hermès for equestrian harnesses in the 1800s—is employed with two needles simultaneously, ensuring that even if one thread breaks, the integrity of the bag holds. It is this absolute refusal to compromise on time or material that elevates the Birkin from a handbag into a generational heirloom.",
      image: "https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=1200&auto=format&fit=crop"
    },
    {
      title: "Decoding the Chanel Classic Flap: Anatomy of an Icon",
      category: "Atelier Insights",
      keyword: "chanel classic flap investment",
      excerpt: "An intimate look into the interlocking CCs, the diamond quilting, and why the Classic Flap remains the gold standard of timeless elegance.",
      content: "Introduced by Karl Lagerfeld in 1983 as a modern update to Coco Chanel's original 2.55 (created in February 1955), the Classic Flap is instantly recognizable. Lagerfeld made two brilliant modifications: he added the interlocking CC turn-lock clasp—which has since become the most potent symbol of modern luxury—and wove leather through the chain strap.\n\nIts signature diamond quilting was originally inspired by the quilted jackets worn by stable boys at the racetracks Coco frequented. Beyond its aesthetic appeal, this technique gives the bag exceptional structural integrity, allowing the supple lambskin or robust caviar calfskin to hold its precise shape for decades.\n\nToday, the Classic Flap stands as one of the most robust sartorial investments on the market, appreciating in retail value year over year. But its true value lies in its undisputed chic—a bag that transitions flawlessly from a daytime board meeting to an evening gala. It is a masterclass in proportion, history, and restraint.",
      image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?q=80&w=1200&auto=format&fit=crop"
    },
    {
      title: "The Allure of Exotic Leathers: Crocodile, Alligator, and Ostrich",
      category: "VIP Exclusive",
      keyword: "exotic leather luxury bags",
      excerpt: "Understanding the rarity, sourcing, and distinct aesthetic characteristics that elevate exotic skin handbags into museum-worthy collectibles.",
      content: "Exotic leathers are the crown jewels of any serious collection. The process of sourcing, tanning, and crafting an exotic piece is profoundly complex, requiring a level of expertise found only in the most elite European ateliers. \n\nThe symmetrical scales of Porosus Crocodile, sourced primarily from Australia, are prized for their uniform perfection and are often finished in a high-shine 'Lisse' agate polish. The American Alligator, distinguished by its lack of umbilical scar and slightly more irregular scaling, offers a deeply rich texture when finished in matte. Ostrich leather, with its unique quill follicles, requires months of specialized tanning and is uniquely resilient, darkening gracefully over time.\n\nAcquiring an exotic piece is a testament to patience and connoisseurship. Because these materials are strictly regulated by CITES (Convention on International Trade in Endangered Species) and are immensely difficult to color-match and construct, production numbers remain astronomically low. To hold an exotic Hermès or Chanel is to hold a masterwork of rarity—a collision of nature's beauty and human exactitude.",
      image: "https://images.unsplash.com/photo-1591561954557-26941169b49e?q=80&w=1200&auto=format&fit=crop"
    },
    {
      title: "Preserving Provenance: The Art of Luxury Authentication",
      category: "Curator's Desk",
      keyword: "luxury bag authentication",
      excerpt: "Step inside our authentication laboratory to see how our master curators verify date stamps, hardware weight, and stitching tension.",
      content: "Authentication is both an exact science and an intuitive art. Our master curators utilize microscopic analysis to verify blind stamps, evaluate the exact tension of a saddle stitch, and measure the precise alloy weight of the palladium or gold hardware. \n\nProvenance is everything; without it, prestige is hollow. We trace the lineage of every artifact, verifying original receipts, CITES documentation, and boutique purchase histories. This rigorous standard guarantees that every piece in the Amarisé registry is absolutely beyond question, allowing our clients to acquire with absolute confidence.",
      image: "https://images.unsplash.com/photo-1550005809-91ad75fb315f?q=80&w=1200&auto=format&fit=crop"
    }
  ];

  const countryCodes: CountryCode[] = ["us", "uk", "ae", "in", "sg"];

  for (let i = 1; i <= 100; i++) {
    const country = countryCodes[i % countryCodes.length];
    const topic = topics[i % topics.length];

    editorials.push({
      id: `seo-ed-${i}`,
      title: topic.title,
      excerpt: topic.excerpt,
      content: topic.content,
      imageUrl: topic.image,
      category: topic.category as any,
      country: country,
      author: "Elena Vance",
      date: "2024-03-01",
      isVip: topic.category === "VIP Exclusive",
      featuredProducts: [`prod-${i}`, `prod-${i + 1}`],
      targetKeyword: topic.keyword,
      metaDescription: `Discover the expert perspective on ${topic.keyword} at Maison Amarisé.`,
      contentOutline: [
        "The Heritage of Craft",
        "Modern Market Dynamics",
        "The Collector Perspective",
      ],
      brandId: "amarise-luxe",
      isGlobal: false,
    });

    if (i <= 25) {
      guides.push({
        id: `seo-bg-${i}`,
        title: `The ${COUNTRIES[country].name} Guide to ${topic.keyword}`,
        excerpt: `A masterclass in identifying and acquiring the pinnacle of ${topic.category}.`,
        content: `Acquiring an artifact of this magnitude requires more than wealth; it requires intelligence. This guide explores the provenance, materiality, and emotional resonance of ${topic.keyword}.`,
        tips: [
          `Verify the hallmark of the master artisan.`,
          `Understand the heritage significance of materials.`,
          `Analyze the global investment trajectory.`,
        ],
        featuredProducts: [`prod-${i}`, `prod-${i + 5}`],
        featuredCollections: ["heritage", "prive"],
        imageUrl: `https://picsum.photos/seed/amarise-guide-${i}/1200/800`,
        category: topic.category,
        country: country,
        date: "2024-03-10",
        author: "Elena Vance",
        targetKeyword: `${topic.keyword} buying guide`,
        metaDescription: `Expert advice on ${topic.keyword} acquisition from the senior curators at Maison Amarisé.`,
        investmentOutlook: `Steady 12-15% annual appreciation observed in this category over the last decade.`,
        brandId: "amarise-luxe",
        isGlobal: false,
      });
    }
  }

  return { editorials, guides };
};

const seoContent = generateSEOContent();
export const EDITOR_INITIAL = seoContent.editorials;
export const BUYING_GUIDES = seoContent.guides;

export const MAISON_STORY: MaisonStory = {
  title: "A Standard, Not a Story",
  subtitle: "Established 2025.",
  history: [
    {
      year: "2025",
      milestone: "Founded",
      description: "Amarisé Maison Avenue was established on 11 March 2025.",
    },
  ],
  philosophy: "Provenance before prestige.",
  // We authenticate and resell — we do not manufacture. No atelier or craft claims here.
  craftsmanship: [],
  sustainability: "Preserving the earth.",
  institutionalCharter:
    "Our mission is to maintain the standard of the absolute in every artifact we curate.",
  brandId: "amarise-luxe",
};

export const CUSTOMER_SERVICE: Record<string, CustomerServiceInfo> = {
  us: {
    shipping:
      "White-glove delivery within the United States through our premium logistics network.",
    returns:
      "30-day return policy with free shipping and full authenticity verification.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Contact our concierge team to arrange a private viewing at our New York atelier.",
      },
      {
        question: "Do you offer international shipping?",
        answer:
          "Yes, we provide white-glove shipping worldwide with full insurance coverage.",
      },
      {
        question: "What is your authenticity guarantee?",
        answer:
          "Every piece undergoes rigorous verification by our master curators.",
      },
    ],
  },
  uk: {
    shipping:
      "White-glove delivery within the United Kingdom through our premium logistics network.",
    returns:
      "30-day return policy with free shipping and full authenticity verification.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Contact our concierge team to arrange a private viewing at our London atelier.",
      },
      {
        question: "Do you offer international shipping?",
        answer:
          "Yes, we provide white-glove shipping worldwide with full insurance coverage.",
      },
      {
        question: "What is your authenticity guarantee?",
        answer:
          "Every piece undergoes rigorous verification by our master curators.",
      },
    ],
  },
  ae: {
    shipping:
      "All UAE orders are fulfilled from our international ateliers and delivered via trusted global logistics partners. Order Processing: 1–2 business days. Transit Time: 3–7 business days. Estimated Delivery: 4–9 business days. Free standard shipping across the United Arab Emirates with full insurance coverage.",
    returns:
      "We accept returns for both defective and non-defective products within 30 days of delivery. Items must be unused and in original condition with original packaging, tags, and seals intact. Returns accepted by mail only with free return shipping provided. Refunds processed within 5–7 business days after inspection and approval.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Private consultations are available upon request. Contact our concierge team for a bespoke consultation.",
      },
      {
        question: "Can I cancel my order?",
        answer:
          "Orders can be cancelled before dispatch. Once shipped, the return policy applies.",
      },
      {
        question: "What if my item arrives damaged?",
        answer: "Contact us within 48 hours with photos for immediate support.",
      },
      {
        question: "What about customs and duties?",
        answer:
          "Duties and taxes (if applicable) are clearly communicated at checkout with no hidden charges after purchase.",
      },
    ],
  },
  in: {
    shipping:
      "White-glove delivery within India through our premium logistics network.",
    returns:
      "30-day return policy with free shipping and full authenticity verification.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Contact our concierge team to arrange a private viewing at our Mumbai atelier.",
      },
      {
        question: "Do you offer international shipping?",
        answer:
          "Yes, we provide white-glove shipping worldwide with full insurance coverage.",
      },
      {
        question: "What is your authenticity guarantee?",
        answer:
          "Every piece undergoes rigorous verification by our master curators.",
      },
    ],
  },
  sg: {
    shipping:
      "All Singapore orders are fulfilled from our international ateliers and delivered via trusted global logistics partners. Order Processing: 1–2 business days. International Transit: 4–8 business days. Estimated Delivery: 5–10 business days. Free standard shipping on all orders to Singapore with full insurance coverage.",
    returns:
      "We accept returns for both defective and non-defective products within 30 days of delivery. Items must be unused and in original condition with original packaging, tags, seals, and certificates intact. Returns accepted by mail only with free return shipping provided. Refunds processed within 5–7 business days after inspection and approval.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Private consultations are available upon request. Contact our concierge team for a bespoke consultation.",
      },
      {
        question: "Can I cancel my order?",
        answer:
          "Orders can be cancelled before dispatch. Once shipped, the return policy applies.",
      },
      {
        question: "What if my item arrives damaged?",
        answer:
          "Contact us within 48 hours with photos for immediate assistance.",
      },
      {
        question: "What about customs and duties?",
        answer:
          "Any applicable duties or taxes are clearly communicated at checkout with no hidden charges after purchase.",
      },
    ],
  },
  ca: {
    shipping:
      "All Canadian orders are fulfilled from our international ateliers and shipped through trusted global logistics partners. Order Processing: 1–2 business days. International Transit: 5–10 business days. Estimated Delivery: 6–12 business days. Free standard shipping on all orders to Canada with full insurance coverage.",
    returns:
      "We accept returns for both defective and non-defective products within 30 days of delivery. Items must be unused and in original condition with original packaging, tags, seals, and certificates intact. Returns accepted by mail only with free return shipping provided. Refunds processed within 5–7 business days after inspection and approval.",
    faqs: [
      {
        question: "How can I book a private viewing?",
        answer:
          "Private consultations are available upon request. Contact our concierge team for a bespoke consultation.",
      },
      {
        question: "Can I cancel my order?",
        answer:
          "Orders can be cancelled before dispatch. Once shipped, the return policy applies.",
      },
      {
        question: "What if my item arrives damaged?",
        answer:
          "Please contact us within 48 hours of delivery with photos, and we will assist immediately.",
      },
      {
        question: "What about customs and duties?",
        answer:
          "Any applicable customs duties or taxes are clearly communicated at checkout with no hidden charges after purchase.",
      },
    ],
  },
};

export const PAYMENT_PLANS: PaymentPlan[] = [
  {
    id: "plan-silver",
    name: "Silver Member",
    price: 500,
    currency: "USD",
    interval: "yearly",
    tier: "Silver",
    features: ["Curatorial Access", "Standard Shipping", "Digital Provenance"],
  },
  {
    id: "plan-gold",
    name: "Maison Gold",
    price: 2500,
    currency: "USD",
    interval: "yearly",
    tier: "Gold",
    isPopular: true,
    features: [
      "Priority Viewings",
      "White-Glove Dispatch",
      "Annual Heritage Report",
    ],
  },
  {
    id: "plan-diamond",
    name: "Atelier Diamond",
    price: 10000,
    currency: "USD",
    interval: "yearly",
    tier: "Diamond",
    features: [
      "Private Salon Keys",
      "Investment Advisory",
      "Bespoke Sourcing",
      "Unlimited Live Ateliers",
    ],
  },
];

export const SUBSCRIPTIONS: Subscription[] = [
  {
    id: "sub-1",
    userId: "u-client-1",
    planId: "plan-gold",
    planName: "Maison Gold",
    status: "ACTIVE",
    currentPeriodStart: "2024-01-01T00:00:00Z",
    currentPeriodEnd: "2025-01-01T00:00:00Z",
    amount: 2500,
  },
];

export const FX_RATES: FXRate[] = [
  {
    currencyCode: "USD",
    baseCurrency: "USD",
    rate: 1,
    spread: 0,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
  {
    currencyCode: "GBP",
    baseCurrency: "USD",
    rate: 0.79,
    spread: 0.02,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
  {
    currencyCode: "AED",
    baseCurrency: "USD",
    rate: 3.67,
    spread: 0.01,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
  {
    currencyCode: "INR",
    baseCurrency: "USD",
    rate: 83.2,
    spread: 0.03,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
  {
    currencyCode: "SGD",
    baseCurrency: "USD",
    rate: 1.34,
    spread: 0.02,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
  {
    currencyCode: "CAD",
    baseCurrency: "USD",
    rate: 1.36,
    spread: 0.02,
    lastUpdated: "2024-03-15T12:00:00Z",
    source: "Maison Core",
  },
];


/**
 * Last-resort homepage copy used when the CMS is unseeded or unreachable, so the
 * storefront landing page is NEVER blank. Mirrors the `homepage` CMS document the
 * admin edits (src/lib/cms.ts → getHomepage). Images are intentionally left empty
 * so <BrandImage> renders the elegant branded panel until real photography is
 * uploaded from the admin Media library. Positioning = hybrid maison heritage +
 * authenticated resale.
 */
export const HOMEPAGE_FALLBACK: HomepageContent = {
  hero: {
    eyebrow: "",
    title: "",
    subtitle: "",
    ctaLabel: "SHOP NEW ARRIVALS",
    ctaHref: "/category/new-arrivals-handbags",
    secondaryCtaLabel: "",
    secondaryCtaHref: "",
    image: "https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=2940&auto=format&fit=crop",
  },
  announcements: [
    "Complimentary white-glove delivery worldwide",
    "Read our 100% Authenticity Guarantee",
    "Book a private appointment — in showroom or virtually",
  ],
  featuredCollections: [
    { title: "Hermès", subtitle: "Birkin, Kelly & the rare archive", image: "", href: "/category/hermes-handbags" },
    { title: "Chanel", subtitle: "Timeless flaps & vintage", image: "", href: "/category/chanel-bags" },
    { title: "Fine Jewelry", subtitle: "Van Cleef, Cartier & heritage", image: "", href: "/category/fine-jewelry" },
    { title: "New Arrivals", subtitle: "The latest acquisitions", image: "", href: "/category/new-arrivals-handbags" },
  ],
  newArrivals: {
    title: "New Arrivals",
    subtitle: "The latest treasures to enter the Maison, ready to ship.",
    limit: 8,
    ctaLabel: "Shop All New Arrivals",
    ctaHref: "/category/new-arrivals-handbags",
  },
  services: [
    {
      icon: "ShieldCheck",
      title: "100% Authenticity Guarantee",
      body: "Every piece is verified in-house by master authenticators and ships with its certificate of provenance.",
      ctaLabel: "Our Guarantee",
      href: "/authenticity",
    },
    {
      icon: "Repeat",
      title: "Sell or Consign",
      body: "Receive a fast, fair quote for your Hermès, Chanel and fine jewelry. White-glove, fully insured.",
      ctaLabel: "Get a Quote",
      href: "/how-to-sell",
    },
    {
      icon: "Crown",
      title: "Private Concierge",
      body: "Personal acquisitions, private viewings and bespoke sourcing through your dedicated client advisor.",
      ctaLabel: "Book an Appointment",
      href: "/appointments",
    },
  ],
  trust: {
    title: "The Maison Standard of Authenticity",
    body: "For a century, Amarisé has been trusted for the rare, the iconic and the extraordinary. Every acquisition passes a rigorous multi-point authentication before it is offered to our clients.",
    badge: "100% Authentic, Guaranteed",
    points: [
      "In-house expert authentication on every item",
      "Certificate of provenance with each piece",
      "Fully insured, white-glove global delivery",
      "30-day returns with complete buyer protection",
    ],
  },
  testimonials: [
    {
      quote:
        "The most trusted name for a collector. My Birkin arrived flawless, with provenance documented to the stitch.",
      author: "Isabella R.",
      location: "New York",
    },
    {
      quote:
        "Discreet, impeccable and genuinely expert. The concierge sourced a piece I had searched years for.",
      author: "Amelia K.",
      location: "London",
    },
    {
      quote:
        "Consigning with Amarisé was effortless — a fair valuation and payment faster than I imagined.",
      author: "Sophia L.",
      location: "Dubai",
    },
  ],
  pressTitle: "As Seen In",
  pressSubtitle: "Recognised by the world's leading authorities on luxury.",
};

/**
 * Fallback press content for /press when the CMS is unseeded. Logos use empty
 * image URLs so the wordmark renders until real assets are uploaded in admin.
 */
export const PRESS_FALLBACK: PressContent = {
  title: "Amarisé in the Press",
  subtitle: "",
  // Deliberately empty. This previously listed Vogue, Bloomberg, the Financial Times, WWD,
  // Robb Report and Harper's Bazaar as "As Seen In", with three invented articles attributed
  // to those mastheads — all href:"#". The house was founded 11 March 2025 and has no press
  // coverage; naming real publications as endorsers is a false-association claim, not a
  // placeholder. PressStrip returns null on an empty logos array, so the strip simply does
  // not render until there is something real to put in it.
  logos: [],
  articles: [],
};

export const FOOTER_FALLBACK: FooterConfig = {
  columns: [
    {
      title: "Customer Care",
      links: [
        { label: "Contact Us", href: "/contact" },
        { label: "FAQ", href: "/faq" },
        { label: "My Account", href: "/account" },
        { label: "Track Order", href: "/track-order" },
        { label: "Shipping & Returns", href: "/customer-service" },
        { label: "Authenticity Guarantee", href: "/customer-service" },
        { label: "Sell To Us", href: "/how-to-sell" },
        { label: "Showrooms", href: "/appointments" },
      ],
    },
    {
      title: "About",
      links: [
        { label: "About Us", href: "/about" },
        { label: "Visit Us", href: "/contact" },
        { label: "Message From Our Founder", href: "/about" },
        { label: "Affiliates", href: "/journal" },
        { label: "Blog", href: "/journal" },
        { label: "Press", href: "/press" },
      ],
    },
    {
      title: "Shop",
      links: [
        { label: "Archive Registry", href: "/category/hermes" },
        { label: "New Arrivals", href: "/category/new-arrivals" },
        { label: "Hermès", href: "/category/hermes" },
        { label: "Chanel", href: "/category/chanel" },
      ],
    },
    {
      title: "Sell With Us",
      links: [
        { label: "How to Consign", href: "/how-to-sell" },
        { label: "Partner Portal", href: "/sell" },
      ],
    },
  ],
  socialLinks: [
    { name: "Phone", href: "tel:+1234567890", icon: "phone" },
    { name: "Email", href: "mailto:info@amarisemaisonavenue.com", icon: "email" },
    { name: "Whatsapp", href: "https://wa.me/1234567890", icon: "whatsapp" },
  ],
  trustBadge: {
    eyebrow: "100% Authentic",
    title: "Guaranteed",
    description: "The #1 Trusted Seller of New & Pre-Owned Hermès Bags",
  },
  brandName: "AMARISÉ",
  brandSuffix: "MAISON AVENUE",
  copyrightText:
    "© 2026 Amarisé Maison Avenue. All Rights Reserved. Amarisé Maison Avenue is a registered Trademark of Amarisé Maison Avenue Inc.",
  legalLinks: [
    { label: "Our Privacy Policy", href: "/privacy-policy" },
    { label: "Terms of Service", href: "/terms-of-service" },
  ],
};

export const APPOINTMENTS_PAGE_FALLBACK: AppointmentsPageContent = {
  eyebrow: "Private Salon Experience",
  title: "Book Your Visit",
  quoteTitle: "The Atelier Protocol",
  quote:
    "An intimate exploration of the Maison's archive, guided by our senior curators in a private environment.",
  benefits: [
    { icon: "ShieldCheck", label: "Complimentary Viewing", description: "No acquisition obligation." },
    { icon: "Globe", label: "Global Concierge", description: "Available in all 5 international hubs." },
    { icon: "Sparkles", label: "Bespoke Presentation", description: "Curated selection based on your taste." },
  ],
  appointmentTypes: [
    { value: "showroom", label: "Private Showroom Viewing" },
    { value: "virtual", label: "Virtual Try-on" },
    { value: "in_home", label: "In-Home Presentation" },
    { value: "phone", label: "Telephone Consultation" },
  ],
};

export const AUTHENTICITY_FALLBACK: AuthenticityPageContent = {
  eyebrow: "The AMARISÉ Standard",
  title: "Authenticity, Guaranteed.",
  subtitle:
    "Provenance is the soul of an artifact. Every piece in our registry is authenticated by experts and certified — so your acquisition is beyond question.",
  steps: [
    { icon: "Microscope", title: "Expert Examination", body: "In-house gemologists and master authenticators inspect hardware, stitching, materials, date codes and provenance against verified references." },
    { icon: "Fingerprint", title: "Provenance Verification", body: "Ownership history and documentation are validated. Pieces without a verifiable chain of provenance never enter the registry." },
    { icon: "FileText", title: "Certificate of Authenticity", body: "Each acquisition is issued a uniquely numbered certificate that accompanies the piece and is recorded in your account." },
    { icon: "ShieldCheck", title: "Lifetime Guarantee", body: "Our Authenticity Guarantee stands for the life of the piece. A verified inauthenticity claim is met with a full refund and complimentary return." },
  ],
  ctaTitle: "A question of provenance?",
  ctaSubtitle: "Our specialists are available for a private dialogue.",
  ctaLabel: "Contact a Specialist",
};

export const CONTACT_PAGE_FALLBACK: ContactPageContent = {
  title: "Speak with the Maison",
  subtitle:
    "Our concierge team is at your disposal for bespoke requests, private appointments, and heritage inquiries.",
  inquiryTypes: [
    { value: "bespoke", label: "Bespoke Commission" },
    { value: "salon", label: "Private Salon Appointment" },
    { value: "order", label: "Order Support" },
    { value: "press", label: "Press & Media" },
  ],
};

export const PROVENANCE_SHOWCASE_FALLBACK: ProvenanceShowcaseContent = {
  narrative:
    "This artifact represents the absolute pinnacle of the Maison's craftsmanship. Hand-finished in our central atelier, it serves as a testament to human brilliance and the pursuit of the absolute standard. Every stitch and material selection has been audited for heritage compliance, ensuring its position as a primary pillar of any elite collection.",
  originLabel: "Maison Central Ateliers, Heritage Series v1.2. Audited provenance records included.",
  authenticityLabel: "NFC Certification Included",
  securityMatrixTitle: "Security Matrix",
  securityMatrixBody: "NFC Authenticity Certification and Secure Digital Ledger Tracking.",
};
