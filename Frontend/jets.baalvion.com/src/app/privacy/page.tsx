import LegalPage from "@/components/LegalPage";
import { brand } from "@/content";
export const metadata = { title: "Privacy policy — Baalvion Jets", description: "How Baalvion Jets handles the details you give us.", alternates: { canonical: "/privacy" } };
export default function Page() {
  return (<LegalPage title="Privacy policy" path="/privacy">
    <p>{brand.legal} operates {brand.full}. We collect the details you enter in the quote form (name, phone, email, trip details, notes) only to prepare and send you a charter quote and to arrange your flight. We do not sell your data. We share it with aircraft operators only as needed to quote or operate your trip. Ask us to delete your details at any time through the contact page.</p>
    <p>If you sign in to the member area, your account is held by the central Baalvion sign-in service, and we keep a member record with your name, email, phone, company, your requests, the offers we make you and the status of your payments. Card and bank details are entered with our payment partners and are never seen or stored by us. We keep records as long as needed to run your trips and meet legal and accounting duties.</p>
    <p>We use Google Analytics cookies only if you accept them in the cookie banner. If you decline, no analytics cookies are set.</p>
    <p>After you accept an offer we ask for passenger details: name as on the passport, nationality, date of birth, passport number and expiry date. We use them only to arrange the trip, so the operator, airports and authorities can clear the flight. They are visible to you and to Baalvion Jets staff, are never put in emails, and every time staff open them it is recorded. Ask us to delete them after your trip through the contact page.</p>
    <p className="muted">Draft wording for owner approval.</p>
  </LegalPage>);
}
