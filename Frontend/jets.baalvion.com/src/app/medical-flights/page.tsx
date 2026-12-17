import Link from "next/link";
import Shell from "@/components/Shell";
export const metadata = { title: "Medical and urgent flights | Baalvion Jets", description: "Urgent and medical flight enquiries: how Baalvion Jets approaches them, with specialist operators and what we can and cannot do.", alternates: { canonical: "/medical-flights" } };
export default function Page() {
  return (<Shell title="Medical and urgent flights" path="/medical-flights"><h1>Urgent and medical flights.</h1>
    <p className="note">In an emergency, call your local emergency number first. This service is not an emergency line.</p>
    <p>For planned patient transfers and urgent trips, we ask operators that specialise in medical flights whether they can help, and we tell you plainly what each can offer.</p>
    <h2>What we do</h2><ul><li>Contact specialist operators for the route and dates you give us.</li><li>Pass on what the operator needs to know: the route, the number of people and any equipment.</li><li>Put the operator, aircraft, price and terms in writing before you decide.</li></ul>
    <h2>What we do not do</h2><ul><li>We do not provide medical advice or medical staff. Medical crew, equipment and clearances are the operator’s and the treating doctors’ responsibility.</li><li>We cannot promise a time. Availability depends on the operator.</li></ul>
    <p>Call or WhatsApp us on the number in the footer, or <Link href="/#book" className="link">send a request</Link> and say it is urgent in the notes.</p></Shell>);
}
