
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SubPageHero, SubPageContent } from "@/components/sub-page-hero";

export const metadata = {
  title: "Working at Baalvion | Careers",
  description: "Join the team architecting the future of global trade infrastructure. Explore careers and open roles at Baalvion Industries.",
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://about.baalvion.com/careers",
  },
  openGraph: {
    title: "Working at Baalvion | Careers",
    description: "Join the team architecting the future of global trade infrastructure. Explore careers and open roles at Baalvion Industries.",
    url: "https://about.baalvion.com/careers",
    siteName: "Baalvion Operating System (BOS)",
    images: [{ url: "https://about.baalvion.com/api/og?title=Careers+at+Baalvion&eyebrow=Baalvion+Industries", width: 1200, height: 630, alt: "Careers at Baalvion" }],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Working at Baalvion | Careers",
    description: "Join the team architecting the future of global trade infrastructure. Explore careers and open roles at Baalvion Industries.",
    images: ["https://about.baalvion.com/api/og?title=Careers+at+Baalvion&eyebrow=Baalvion+Industries"],
  },
};

export default function CareersPage() {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main>
        <SubPageHero category="Talent" title="Working at Baalvion" />
        <SubPageContent>
          <div className="max-w-3xl mx-auto text-center space-y-8 py-20">
            <p className="text-xl text-gray-600 leading-relaxed">
              We are looking for visionaries, architects, and engineers to build the global trade infrastructure of tomorrow.
            </p>
            <div className="pt-10">
              <a
                href="https://jobs.baalvion.com/careers"
                className="inline-block px-8 py-4 bg-gray-50 border border-gray-200 rounded-sm text-sm font-bold text-gray-700 uppercase tracking-widest hover:border-gray-400"
              >
                See open roles
              </a>
            </div>
          </div>
        </SubPageContent>
      </main>
      <Footer />
    </div>
  );
}
