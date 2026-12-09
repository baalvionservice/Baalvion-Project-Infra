/**
 * Every indexable page. Drives the sitemap, pre-rendering, canonical URLs and breadcrumbs.
 * `title`/`description` are only for pages that do not set their own with <SEOHead>.
 */
export const SITE_URL = "https://proxy.baalvionstack.com";

export interface PublicPage {
  path: string;
  label: string;
  title?: string;
  description?: string;
}

export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", label: "Home" },
  { path: "/pricing", label: "Pricing" },
  { path: "/residential", label: "Residential Proxies", title: "Residential Proxies", description: "Residential proxies from Baalvion NetStack: how they work, targeting options and common uses." },
  { path: "/mobile", label: "Mobile Proxies", title: "Mobile Proxies", description: "Mobile carrier proxies from Baalvion NetStack: how they work and common uses." },
  { path: "/datacenter", label: "Datacenter Proxies", title: "Datacenter Proxies", description: "Datacenter proxies from Baalvion NetStack for high-volume, speed-sensitive work." },
  { path: "/proxy-comparison", label: "Proxy Comparison" },
  { path: "/enterprise", label: "Enterprise" },
  { path: "/enterprise-vs-smb", label: "Enterprise vs SMB" },
  { path: "/docs", label: "Documentation", title: "Documentation", description: "Setup guides and API reference for Baalvion NetStack proxies." },
  { path: "/integrations", label: "Integrations" },
  { path: "/case-studies", label: "Case Studies", title: "Case Studies", description: "How proxy infrastructure from Baalvion NetStack is applied to real tasks." },
  { path: "/infrastructure", label: "Infrastructure" },
  { path: "/calculator", label: "Calculator", title: "Proxy Cost Calculator", description: "Estimate what your proxy usage would cost on Baalvion NetStack." },
  { path: "/book-demo", label: "Book a Demo" },
  { path: "/faq", label: "FAQ" },
  { path: "/blog", label: "Blog" },
  { path: "/about", label: "About Us", title: "About Us", description: "About Baalvion NetStack, a product of Baalvion Industries Private Limited." },
  { path: "/contact", label: "Contact", title: "Contact", description: "Contact Baalvion NetStack about sales, support, billing or abuse reports." },
  { path: "/status", label: "Status", title: "Service Status", description: "Current service status of Baalvion NetStack." },
  { path: "/security", label: "Security", title: "Security", description: "How Baalvion NetStack approaches the security of accounts and traffic." },
  { path: "/sla", label: "SLA", title: "Service Level Agreement", description: "The Baalvion NetStack service level agreement." },
  { path: "/changelog", label: "Changelog" },
  { path: "/terms", label: "Terms & Conditions", title: "Terms and Conditions", description: "Terms and conditions for using Baalvion NetStack." },
  { path: "/privacy", label: "Privacy Policy", title: "Privacy Policy", description: "How Baalvion NetStack collects, uses and protects personal data." },
  { path: "/aup", label: "Acceptable Use", title: "Acceptable Use Policy", description: "What Baalvion NetStack proxies may and may not be used for." },
  { path: "/refund", label: "Refund Policy", title: "Refund Policy", description: "When and how Baalvion NetStack payments are refunded or cancelled." },
  { path: "/shipping-policy", label: "Shipping & Delivery", title: "Shipping and Delivery Policy", description: "How Baalvion NetStack services are delivered after purchase." },
  { path: "/payments", label: "Payments", title: "Payments", description: "Payment methods and billing for Baalvion NetStack." },
  { path: "/grievance", label: "Grievance Redressal", title: "Grievance Redressal", description: "How to raise a grievance with Baalvion NetStack and who handles it." },
  { path: "/cookies", label: "Cookie Policy" },
  { path: "/compliance-info", label: "Compliance", title: "Compliance", description: "Compliance information for Baalvion NetStack." },
  { path: "/transparency", label: "Transparency", title: "Transparency", description: "Transparency information for Baalvion NetStack." },
];

export const pageFor = (pathname: string) =>
  PUBLIC_PAGES.find((p) => p.path === (pathname === "/" ? "/" : pathname.replace(/\/$/, "")));
