import Boot from "@/components/Boot";
import Hero from "@/components/Hero";
import RouteGlobe from "@/components/RouteGlobe";
import Fleet from "@/components/Fleet";
import Day from "@/components/Day";
import Reveal from "@/components/Reveal";
import Count from "@/components/Count";
import QuoteForm from "@/components/QuoteForm";
import Gallery from "@/components/Gallery";
import StickyCta from "@/components/StickyCta";
import { brand, categories, coverage, ways, steps, faqs, trustBar, vetting, promises, intl, compare } from "@/content";

export default function Home() {
  return (<>
    <Boot />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: brand.full, legalName: brand.legal, telephone: brand.phone, description: "Private jet charter broker. Flights from any airport to any airport, worldwide." }) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }) }} />
    <header className="nav"><a href="#journey" className="logo">{brand.name}</a>
      <nav>{[["Broker","intro"],["Routes","routes"],["Fleet","fleet"],["Photos","gallery"],["Safety","trust"],["FAQ","faq"]].map(([t,i]) => <a key={i} href={`#${i}`}>{t}</a>)}</nav>
      <a href="#book" className="btn sm">Book →</a></header>
    <main>
      <Hero />
      <section className="trustbar" aria-label="Why customers can rely on us"><div>{trustBar.map((x,i) => <Reveal key={x.t} className="tb"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{[<path key="a" d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4"/>,<g key="b"><path d="M4 7h16v10H4z"/><path d="M8 12h8"/></g>,<g key="c"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></g>,<g key="d"><path d="M4 13v-1a8 8 0 0116 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/></g>][i]}</svg><div><b>{x.t}</b><span>{x.d}</span></div></Reveal>)}</div></section>
      <section id="intro" className="sec split">
        <Reveal><p className="eyebrow">The broker</p><h2>We don’t own aircraft. That’s the point.</h2>
          <p className="muted">Because we are not tied to a fleet, we have no reason to push one. We find, vet and book aircraft from licensed operators, then bring you options with all-in prices. One broker, one point of contact, any hour.</p></Reveal>
        <Reveal className="facts">
          <div><b><Count to={categories.length} /></b><span>aircraft categories</span></div>
          <div><b><Count to={coverage.airports} /></b><span>airports to choose from</span></div>
          <div><b>24/7</b><span>concierge</span></div>
          <div><b><Count to={coverage.countries} /></b><span>countries and territories</span></div>
        </Reveal>
      </section>
      <section id="routes" className="sec night">
        <Reveal><p className="eyebrow">Fly anywhere</p><h2>Pick any two airports. Watch the route.</h2><p className="muted">Depart from any airport in any country and land at any other. Search by city, airport name or code.</p></Reveal>
        <RouteGlobe />
      </section>
      <Fleet />
      <section id="ways" className="sec"><Reveal><p className="eyebrow">Three ways to fly</p><h2>Pick how you want to buy.</h2></Reveal>
        <div className="grid g3">{ways.map(w => <Reveal key={w.title} className="tile tilt"><span className="mono">{w.k}</span><h3>{w.title}</h3><p className="muted">{w.body}</p><a className="link" href="#book">Ask a broker →</a></Reveal>)}</div></section>
      <section id="gallery" className="sec"><Reveal><p className="eyebrow">See the aircraft</p><h2>Outside, inside and up front.</h2><p className="muted">Real photographs of the aircraft classes we broker. Interiors and cockpits vary by aircraft and operator; your broker confirms the exact one for your trip.</p></Reveal><Gallery /></section>
      <section id="trust" className="sec"><Reveal><p className="eyebrow">Safety and trust</p><h2>What we check before an operator reaches you.</h2><p className="muted">A broker is only as good as the operators it puts in front of you. Before we offer an aircraft, we look for:</p></Reveal>
        <div className="grid g6">{vetting.map((x,i) => <Reveal key={x.t} className="tile"><span className="mono">0{i+1}</span><h3>{x.t}</h3><p className="muted">{x.d}</p></Reveal>)}</div>
        <Reveal><h3 className="cmp-h">On every international trip</h3><div className="grid g4">{intl.map((x,i) => <div key={x.t} className="tile"><span className="mono">0{i+1}</span><h3>{x.t}</h3><p className="muted">{x.d}</p></div>)}</div></Reveal>
        <Reveal className="promises">{promises.map(x => <div key={x.t}><b>{x.t}</b><span>{x.d}</span></div>)}</Reveal>
        <Reveal><h3 className="cmp-h">Why use a broker?</h3><div className="cmp" role="table"><div className="cr hd" role="row"><span /> {compare.cols.map(c => <span key={c} role="columnheader">{c}</span>)}</div>{compare.rows.map(r => <div className="cr" role="row" key={r[0]}>{r.map((c,i) => <span key={i} role={i?"cell":"rowheader"}>{c}</span>)}</div>)}</div></Reveal>
        <Reveal className="about"><p className="eyebrow">Who is behind this</p><p>{brand.full} is a brand of {brand.legal}, part of the <a href="https://baalvion.com" rel="noopener">Baalvion</a> group. Call or WhatsApp <a href={"tel:+" + brand.phoneRaw}>{brand.phone}</a>. Ask us anything about how we work: a broker will answer in plain terms before you commit to anything. Read our <a href="/terms">terms</a>, <a href="/privacy">privacy policy</a> and <a href="/refunds">refund and cancellation policy</a> first.</p></Reveal>
      </section>
      <section id="how" className="sec"><Reveal><p className="eyebrow">How it works</p><h2>From request to wheels up.</h2></Reveal>
        <div className="grid g4">{steps.map(x => <Reveal key={x.k} className="tile"><span className="mono">{x.k}</span><h3>{x.title}</h3><p className="muted">{x.body}</p></Reveal>)}</div></section>
      <Day />
      <section id="faq" className="sec"><Reveal><p className="eyebrow">Questions</p><h2>Before you ask.</h2></Reveal>
        <div className="faq">{faqs.map(f => <details key={f.q}><summary>{f.q}</summary><p className="muted">{f.a}</p></details>)}</div></section>
      <section id="book" className="sec"><Reveal><p className="eyebrow">Request a flight</p><h2>Your quote, from a real broker.</h2></Reveal><QuoteForm /></section>
      <section className="sec endcta"><Reveal><h2>Wheels up. From any airport, to anywhere.</h2><a className="btn" href="#book">Book now →</a></Reveal></section>
    </main>
    <footer className="foot"><nav><a href="#book">Request a flight</a><a href="#fleet">Aircraft categories</a><a href="#routes">Routes</a><a href="#gallery">Photos and credits</a><a href="#trust">Safety</a><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/refunds">Refunds</a><a href="/why-baalvion-jets">Why Baalvion Jets</a><a href="/payments">Payments</a><a href="/pricing">Pricing</a><a href="/empty-legs">Empty legs</a><a href="/for-operators">For operators</a><a href="/how-to-charter">How to charter</a><a href="/dashboard">Member area</a></nav>
      <strong>{brand.full}</strong> <span className="muted">· a brand of {brand.legal}</span>
      <p>Call or WhatsApp: <a href={"tel:+" + brand.phoneRaw}>{brand.phone}</a> · <a href={"https://wa.me/" + brand.phoneRaw}>WhatsApp us</a></p>
      <p>Flights from any airport to any airport, in any country. Our team works from Mumbai, Visakhapatnam and Hyderabad.</p>
      <p className="muted">{brand.full} is a charter broker and does not own or operate aircraft. Flights are operated by licensed operators. Quotes on request. Photographs are credited beside each image; the 3D aircraft model is CC0.</p></footer>
    <StickyCta />
  </>);
}
