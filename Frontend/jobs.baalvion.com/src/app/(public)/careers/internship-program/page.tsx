import { Metadata } from 'next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Check,
  Zap,
  ArrowRight,
  Users,
  Star,
  BookOpen,
  Award,
  ClipboardList,
} from 'lucide-react';
import Link from 'next/link';
import { INTERNSHIP_POLICY, PPO_DISCLAIMER } from '@/config/internship-policy';

export const metadata: Metadata = {
  title: 'Paid Tech Internships in India',
  description:
    'Paid hybrid internships in India: ₹15,000–₹25,000/month stipend, 3–6 months, no application, registration or internship fee, mentorship, certificate and a possible pre-placement offer.',
  keywords: [
    'tech internship India',
    'paid internship India',
    'software internship with stipend',
    'internship with no registration fee',
    'data science internship India',
    'design internship India',
    'PPO internship India',
    'Baalvion internship program',
    'TalentOS internship',
    'final year internship India',
  ],
  alternates: {
    canonical: '/careers/internship-program',
  },
  openGraph: { images: ['/og-image.png'],
    title: 'Paid Tech Internship in India | Baalvion TalentOS',
    description:
      '₹15,000–₹25,000/month stipend, 3–6 months, hybrid, and no fees to apply, register or intern. Pre-placement offers are possible, not guaranteed.',
    url: '/careers/internship-program',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Paid Tech Internship in India | Baalvion',
    description:
      'Paid hybrid internship with a named mentor, monthly written evaluation and no application, registration or internship fee.',
  },
};

const keyTerms = [
  {
    label: 'Fees you pay',
    value: INTERNSHIP_POLICY.fee,
    note: 'To apply, be selected, intern or be placed',
  },
  {
    label: 'Stipend',
    value: INTERNSHIP_POLICY.stipend,
    note: 'Depends on role and performance structure',
  },
  {
    label: 'Duration',
    value: INTERNSHIP_POLICY.duration,
    note: 'Confirmed at offer stage',
  },
  {
    label: 'Mode',
    value: INTERNSHIP_POLICY.mode,
    note: 'At least 3 days a week on-site in India',
  },
];

const fees = [
  'Application fee',
  'Registration fee',
  'Internship or programme fee',
  'Selection fee',
  'Placement fee',
];

const specializations = [
  'Full-Stack Engineering (React, Go)',
  'Cloud & DevOps Engineering (AWS, Kubernetes)',
  'Data Science & Machine Learning',
  'Product Management',
  'UX/UI Design',
  'Talent Acquisition & HR Tech',
];

const competencies = [
  'Technical Proficiency',
  'Problem-Solving & Critical Thinking',
  'Ownership & Accountability',
  'Communication & Collaboration',
  'Adaptability & Learning Agility',
];

const eligibilityGroups = [
  {
    icon: BookOpen,
    label: 'Final-Year Students',
    description:
      'B.Tech, M.Tech, MBA, or equivalent final-year students at any recognized Indian institution.',
  },
  {
    icon: Award,
    label: 'Recent Graduates',
    description:
      'Graduates within the past 12 months who have not yet held a full-time industry role.',
  },
  {
    icon: Users,
    label: 'Career Switchers',
    description:
      'Professionals transitioning into tech, product, or design who can demonstrate foundational skills through projects or coursework.',
  },
  {
    icon: Star,
    label: 'Open Source Contributors',
    description:
      'Self-taught candidates with a strong portfolio, significant open source contributions, or demonstrable side-project history.',
  },
];

const selectionSteps = [
  {
    step: '01',
    title: 'Online Application',
    description:
      'Submit your application with resume, a link to your best work (GitHub, portfolio, or case study), and a short note on which track you are applying for.',
  },
  {
    step: '02',
    title: 'Technical Screen',
    description:
      'A focused 45-minute async technical assessment tailored to your chosen specialization — code problem, product case, or design challenge.',
  },
  {
    step: '03',
    title: 'Live Problem Session',
    description:
      'A 60-minute live session with a Baalvion engineer or domain expert. We evaluate depth of thinking, not just correctness.',
  },
  {
    step: '04',
    title: 'Culture & Values Interview',
    description:
      'A 30-minute conversation about ownership, meritocracy, and how you approach ambiguity. No trick questions — we want to understand how you think.',
  },
  {
    step: '05',
    title: 'Offer & Onboarding',
    description:
      'Selected candidates receive an offer confirming the track, duration, stipend and work location.',
  },
];

const internRoles = [
  {
    title: 'Software Engineering Intern',
    duties: [
      'Work on a real project with a defined outcome',
      'Ship code to production under review from the team you sit with',
      'Pair with engineers to learn how a change moves from idea to running software',
      'Present what you built at the end of the internship',
    ],
  },
  {
    title: 'Data Science Intern',
    duties: [
      'Work on a defined analysis or modelling project with a real question behind it',
      'Learn to work in the data warehouse and the codebase, not only in a notebook',
      'Present your findings to the team at the end, including what did not work',
    ],
  },
  {
    title: 'Marketing Design Intern',
    duties: [
      'Produce social and campaign assets to brand guidelines, with a designer reviewing',
      'Adapt campaign concepts across the formats they need',
      'Learn production: file setup, export, and what a printer will reject',
    ],
  },
];

const sharedDuties = [
  'Deliver the work agreed with your mentor',
  'Work on-site at least 3 days a week',
  'Take part in a review with your mentor every week',
  'Take part in a written performance evaluation every month',
];

const supervision = [
  {
    icon: Users,
    title: 'Named Mentor',
    description:
      'Every intern is assigned a named senior engineer or domain lead for the whole internship.',
  },
  {
    icon: Zap,
    title: 'Weekly Review',
    description:
      'Your mentor reviews your work every week and tells you what to improve.',
  },
  {
    icon: ClipboardList,
    title: 'Monthly Written Evaluation',
    description:
      'Each month you receive written feedback against the five core competencies.',
  },
];

const pathway = [
  {
    title: 'Intern with weekly review',
    description: 'You work on your project with your named mentor.',
  },
  {
    title: 'Be evaluated every month',
    description: 'Written evaluations build the record of your performance.',
  },
  {
    title: 'Strong performers may be offered a role',
    description:
      'Before the internship ends, Baalvion may make a Pre-Placement Offer (PPO) to interns who have performed strongly.',
  },
  {
    title: 'You decide',
    description:
      'A PPO states its own role and terms, including when it starts. You are free to accept or decline it.',
  },
];

const faqs = [
  {
    question: 'Is there any fee to apply for or join the internship?',
    answer:
      'No. Students pay ₹0: there is no application, registration, internship, selection or placement fee. If anyone asks you to pay one, do not pay, and tell us through the contact page.',
  },
  {
    question: 'What is the stipend and how is it determined?',
    answer:
      'The stipend is ₹15,000 to ₹25,000 per month, depending on the internship role and its performance structure. Performance is evaluated every month. The figure that applies to you is confirmed at offer stage.',
  },
  {
    question: 'How long is the internship program?',
    answer:
      'The internship runs for 3 to 6 months. The exact duration is confirmed at offer stage based on your availability and track. If the internship counts toward your degree, check your institution’s requirements before you accept.',
  },
  {
    question: 'Is the internship remote, hybrid, or on-site?',
    answer:
      'It is hybrid. Interns work on-site in India at least 3 days a week.',
  },
  {
    question: 'Who is eligible to apply?',
    answer:
      'Final-year students, recent graduates (within 12 months of graduation), career switchers, and self-taught candidates with a demonstrable portfolio. We do not screen by institution or CGPA. Individual listings state the skills that role needs.',
  },
  {
    question: 'Do I get a completion certificate?',
    answer:
      'Yes. Interns who complete the internship receive a Baalvion completion certificate. It is issued only for an internship that was actually completed.',
  },
  {
    question: 'Is a job guaranteed after the internship?',
    answer:
      'No. Strong performers may receive a Pre-Placement Offer, but it is not guaranteed. Completing the internship or receiving the certificate does not by itself entitle anyone to a job.',
  },
  {
    question: 'How do I apply?',
    answer:
      'Apply through the open positions page, filtered to the job type "Internship". Applying is free. Which tracks are open varies by intake, and each listing states the role.',
  },
];

const relatedLinks = [
  { href: '/careers/full-time', label: 'Full-Time Roles' },
  { href: '/careers/part-time', label: 'Part-Time Roles' },
  { href: '/placement', label: 'Placement Programs' },
  { href: '/careers/hiring-process', label: 'Our Hiring Process' },
  { href: '/about', label: 'About Baalvion' },
];

export default function InternshipProgramPage() {
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://jobs.baalvion.com',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Careers',
        item: 'https://jobs.baalvion.com/careers',
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Internship Program',
        item: 'https://jobs.baalvion.com/careers/internship-program',
      },
    ],
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };

  return (
    <main className="bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Hero */}
      <section className="py-24 sm:py-32 bg-muted/30">
        <div className="container mx-auto px-4 text-center max-w-4xl">
          <Badge variant="outline" className="mb-4">
            India — Hybrid
          </Badge>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight">
            Performance-Based Internship Program
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto">
            A paid, hybrid internship for students and recent graduates, with a
            named mentor, monthly evaluation and a completion certificate.
            Students pay nothing to apply, register or intern.
          </p>
          <div className="mt-8 flex flex-wrap gap-4 justify-center">
            <Button size="lg" asChild>
              <Link href="/careers/open-positions?jobType=Internship">
                Apply Now <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/careers/hiring-process">How We Hire</Link>
            </Button>
          </div>
          <dl className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {keyTerms.map((term) => (
              <div key={term.label} className="rounded-lg border bg-background p-5">
                <dt className="text-sm text-muted-foreground">{term.label}</dt>
                <dd className="mt-1 text-xl font-bold">{term.value}</dd>
                <dd className="mt-2 text-xs text-muted-foreground">{term.note}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Fees */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 max-w-3xl">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-center">
            Students Pay ₹0
          </h2>
          <p className="mt-6 text-lg text-muted-foreground text-center">
            Baalvion charges students no application, registration, internship,
            selection or placement fee.
          </p>
          <ul className="mt-10 divide-y rounded-lg border">
            {fees.map((fee) => (
              <li key={fee} className="flex justify-between gap-4 px-5 py-3">
                <span>{fee}</span>
                <span className="font-semibold">{INTERNSHIP_POLICY.fee}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-muted-foreground text-center">
            Asked to pay one of these by someone claiming to act for Baalvion? Do not pay.{' '}
            <Link href="/contact" className="text-primary underline underline-offset-4">
              Tell us
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Who Should Apply */}
      <section className="py-20 lg:py-32 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight">
              Who Should Apply
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              We evaluate skill and potential, not pedigree. Any one of these
              profiles may apply; each listing states the skills it needs.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
            {eligibilityGroups.map((group) => {
              const Icon = group.icon;
              return (
                <Card key={group.label} className="bg-card">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <CardTitle className="text-base">{group.label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      {group.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6 Specialization Tracks */}
      <section className="py-20 lg:py-32">
        <div className="container mx-auto px-4">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-center mb-12">
            6 Specialization Tracks
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {specializations.map((track) => (
              <Card key={track} className="bg-card">
                <CardContent className="p-6 flex items-center gap-4">
                  <Zap className="h-6 w-6 text-primary shrink-0" />
                  <span className="font-semibold">{track}</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Roles and Responsibilities */}
      <section className="py-20 lg:py-32 bg-muted/30">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight">
              Roles and Responsibilities
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              These are the intern roles we have advertised. Which tracks are open
              varies by intake, and each listing states its own duties.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {internRoles.map((role) => (
              <Card key={role.title} className="bg-card">
                <CardHeader>
                  <CardTitle className="text-base">{role.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc space-y-2 pl-4 text-sm text-muted-foreground">
                    {role.duties.map((duty) => (
                      <li key={duty}>{duty}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
          <h3 className="mt-12 text-2xl font-bold tracking-tight text-center">
            Every intern, whatever the role
          </h3>
          <ul className="mt-6 mx-auto max-w-xl space-y-3">
            {sharedDuties.map((duty) => (
              <li key={duty} className="flex items-start gap-3">
                <Check className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                <span>{duty}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Core Competency + Compensation */}
      <section className="py-20 lg:py-32">
        <div className="container mx-auto px-4 grid md:grid-cols-2 gap-12 items-center max-w-5xl mx-auto">
          <div>
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">
              How You Are Evaluated
            </h2>
            <p className="text-muted-foreground mb-6 text-lg">
              Your mentor reviews your work every week, and you receive a written
              evaluation every month against five core competencies.
            </p>
            <ul className="space-y-4">
              {competencies.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Check className="h-6 w-6 text-green-500 mt-1 shrink-0" />
                  <span className="text-lg">{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Stipend</CardTitle>
              <CardDescription>
                Paid internship. You are paid; you do not pay.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-muted-foreground">
                The stipend depends on the internship role and its performance
                structure. Performance is evaluated every month, and the figure
                that applies to you is confirmed at offer stage.
              </p>
              <div className="text-center p-6 border rounded-lg bg-background">
                <p className="text-sm text-muted-foreground">Stipend Range</p>
                <p className="text-3xl font-bold mt-1">
                  ₹15,000 – ₹25,000 / month
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Depending on role and performance structure
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Supervision and Mentorship */}
      <section className="py-20 lg:py-32 bg-muted/30">
        <div className="container mx-auto px-4">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-center mb-12">
            Supervision and Mentorship
          </h2>
          <div className="grid sm:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {supervision.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="bg-card">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Completion Certificate */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4 max-w-3xl text-center">
          <Award className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight">
            Completion Certificate
          </h2>
          <p className="mt-6 text-lg text-muted-foreground">
            Interns who complete the internship receive a Baalvion completion
            certificate. It is issued only for an internship that was actually
            completed.
          </p>
        </div>
      </section>

      {/* Selection Process */}
      <section className="py-20 lg:py-32 bg-muted/30">
        <div className="container mx-auto px-4 max-w-3xl">
          <div className="text-center mb-12">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight">
              Selection Process
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Five stages, with no selection fee. You can follow your
              application from your dashboard.
            </p>
          </div>
          <ol className="space-y-8">
            {selectionSteps.map((item) => (
              <li key={item.step} className="flex gap-6 items-start">
                <div className="flex-shrink-0 w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <span className="text-primary font-bold text-sm">
                    {item.step}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="mt-1 text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* PPO Pathway */}
      <section className="py-20 lg:py-32">
        <div className="container mx-auto px-4 max-w-3xl text-center">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight">
            From Internship to a Full-Time Role
          </h2>
          <ol className="mt-10 space-y-6 text-left">
            {pathway.map((stage, index) => (
              <li key={stage.title} className="flex gap-5 items-start">
                <span className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{stage.title}</h3>
                  <p className="mt-1 text-muted-foreground">{stage.description}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 rounded-lg border bg-muted/30 p-5 text-left font-medium">
            {PPO_DISCLAIMER}
          </p>
          <div className="mt-8">
            <Button size="lg" asChild>
              <Link href="/careers/open-positions?jobType=Internship">
                Apply to the Internship Program{' '}
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 lg:py-32 bg-muted/30">
        <div className="container mx-auto px-4 max-w-3xl">
          <div className="text-center mb-12">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Everything you need to know before you apply.
            </p>
          </div>
          <Accordion type="single" collapsible className="space-y-2">
            {faqs.map((faq, index) => (
              <AccordionItem key={index} value={`faq-${index}`}>
                <AccordionTrigger className="text-left font-semibold">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <div className="mt-10 text-center">
            <p className="text-muted-foreground">
              Still have questions?{' '}
              <Link
                href="/faqs"
                className="text-primary underline underline-offset-4"
              >
                Visit our full FAQ
              </Link>{' '}
              or{' '}
              <Link
                href="/contact"
                className="text-primary underline underline-offset-4"
              >
                contact our hiring team
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Related Links */}
      <section className="py-20 lg:py-32">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl font-bold tracking-tight">
              Explore More at Baalvion
            </h2>
            <p className="mt-3 text-muted-foreground">
              Looking for other opportunities or want to learn more?
            </p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            {relatedLinks.map((link) => (
              <Button key={link.href} asChild variant="outline" size="lg">
                <Link href={link.href}>{link.label}</Link>
              </Button>
            ))}
            <Button asChild variant="outline" size="lg">
              <a
                href="https://www.baalvion.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Baalvion Corporate Site{' '}
                <ArrowRight className="ml-2 h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
