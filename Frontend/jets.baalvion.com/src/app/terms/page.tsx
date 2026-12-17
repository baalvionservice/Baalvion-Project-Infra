import LegalPage from "@/components/LegalPage";
import { brand } from "@/content";
export const metadata = { title: "Terms of use — Baalvion Jets", description: "Terms for using Baalvion Jets and requesting charter quotes.", alternates: { canonical: "/terms" } };
export default function Page() {
  return (<LegalPage title="Terms of use" path="/terms">
    <p>{brand.name} is a charter broker, a brand of {brand.legal}. We do not own or operate aircraft; flights are operated by licensed operators under their own terms. Quotes are valid for the period stated in the quote. Cancellation and refund terms are set out in each quote and the operator contract.</p>
    <p className="muted">Draft wording for owner approval.</p>
  </LegalPage>);
}
