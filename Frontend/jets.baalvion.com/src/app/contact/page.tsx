import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { brand } from "@/content";
export const metadata = { title: "Contact — Baalvion Jets", description: "Call, WhatsApp or request a private jet quote from Baalvion Jets.", alternates: { canonical: "/contact" } };
export default function Page() {
  return (<LegalPage title="Contact" path="/contact">
    <p>Request a flight with the form on the <Link href="/#book" className="link">home page</Link>. A broker replies with options and all-in prices.</p>
    <p>We arrange flights from any airport to any airport, in any country. Our team works from Mumbai, Visakhapatnam and Hyderabad.</p>
    <p>Call or WhatsApp: <a className="link" href={"tel:+" + brand.phoneRaw}>{brand.phone}</a> · <a className="link" href={"https://wa.me/" + brand.phoneRaw}>WhatsApp us</a></p>
    <p>Email: <a className="link" href={"mailto:" + brand.email}>{brand.email}</a></p>
    <p>{brand.full} is a brand of {brand.legal}.</p>
  </LegalPage>);
}
