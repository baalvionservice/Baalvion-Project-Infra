/**
 * Masthead ticker, the same broadcast-style crawl as admin.baalvion.com, with the Media
 * Network's areas. Pure CSS marquee; items are repeated once so the -50% translate loops.
 */

const SEGMENTS = ['Creators', 'Brands', 'Campaigns', 'Studio', 'Research', 'Revenue', 'Payouts', 'Regions', 'Announcements'];

export default function MarketTicker() {
  return (
    <div className="bv-ticker" aria-hidden="true">
      <div className="bv-ticker__track">
        {[...SEGMENTS, ...SEGMENTS].map((segment, i) => (
          <span key={`${segment}-${i}`} className="bv-ticker__item">
            <span className="bv-ticker__dot" />
            {segment}
          </span>
        ))}
      </div>
    </div>
  );
}
