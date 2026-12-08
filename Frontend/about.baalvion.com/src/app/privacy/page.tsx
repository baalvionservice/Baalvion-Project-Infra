import { sanitizeRichHtml } from "@/lib/sanitize";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { cmsGetSitePage } from "@/lib/cms";

export const dynamic = "force-dynamic";

export const metadata = {
    title: "Privacy Policy | Baalvion",
    description: "Privacy policy for Baalvion global trade infrastructure platform.",
    robots: {
        index: true,
        follow: true,
    },
    alternates: {
        canonical: "https://about.baalvion.com/privacy",
    },
};

const FALLBACK_BODY =
    "<p>This page describes how we collect, use, and protect your personal data. We are committed to transparency and strong data privacy protections.</p>";

export default async function PrivacyPage() {
    // Body is authored by platform admins in the central CMS console (first-party,
    // trusted source — same trust level as hardcoded copy), falling back to the
    // built-in text if the CMS is unreachable.
    const page = await cmsGetSitePage("privacy");
    const title = page?.title || "Privacy Policy";
    const bodyHtml = page?.bodyHtml || FALLBACK_BODY;

    return (
        <div className="min-h-screen bg-white">
            <Navbar />
            <main className="max-w-4xl mx-auto p-8">
                <h1 className="text-3xl font-bold mb-4">{title}</h1>
                <div
                    className="prose prose-gray max-w-none text-gray-600 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(bodyHtml) }}
                />
                <h2 className="text-xl font-bold mt-8 mb-3">Analytics</h2>
                <p className="text-gray-600 leading-relaxed">If you accept in the cookie banner, we use Google Analytics to count visits to our public pages and see which pages are useful. Google sets cookies and receives details such as the page address, your browser and device type and your approximate location. We have turned off Google signals and advertising personalisation. Nothing is loaded unless you accept. To change your answer, delete this site&apos;s cookies and stored data in your browser, and the banner will ask again.</p>
            </main>
            <Footer />
        </div>
    );
}
