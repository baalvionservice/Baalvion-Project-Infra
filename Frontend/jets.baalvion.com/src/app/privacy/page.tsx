import LegalPage from "@/components/LegalPage";
import { brand } from "@/content";
export const metadata = { title: "Privacy policy — Baalvion Jets", description: "How Baalvion Jets handles the details you give us.", alternates: { canonical: "/privacy" } };
export default function Page() {
  return (<LegalPage title="Privacy policy" path="/privacy">
    <p>{brand.legal} operates {brand.full}. We collect the details you enter in the quote form (name, phone, email, trip details, notes) only to prepare and send you a charter quote and to arrange your flight. We do not sell your data. We share it with aircraft operators only as needed to quote or operate your trip. Ask us to delete your details at any time through the contact page.</p>
    <p>We use Google Analytics cookies only if you accept them in the cookie banner. If you decline, no analytics cookies are set.</p>
    <p className="muted">Draft wording for owner approval.</p>
  </LegalPage>);
}
