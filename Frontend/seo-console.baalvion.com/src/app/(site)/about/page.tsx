import { CIN, ENTITY_TYPE, formatAddress, INCORPORATED_ON, LEGAL_ENTITY_NAME, OPERATING_ADDRESS, REGISTERED_ADDRESS } from '@baalvion/company';
import { meta } from '@/lib/site';
import { date, PRODUCT } from '@/lib/text';

export const metadata = meta('/about', 'About', `${PRODUCT} is made by ${LEGAL_ENTITY_NAME}.`);

export default function AboutPage() {
  const rows = [['Company', LEGAL_ENTITY_NAME], ['Type', ENTITY_TYPE], ['Company number (CIN)', CIN], ['Incorporated', date(INCORPORATED_ON)], ['Registered office', formatAddress(REGISTERED_ADDRESS)], ['Operating address', formatAddress(OPERATING_ADDRESS)]];
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-[32px]">About {PRODUCT}</h1>
      <p>{PRODUCT} began as the tool we use to look after our own websites. It is in beta.</p>
      <dl className="panel divide-y divide-line">
        {rows.map(([label, value]) => <div key={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[180px_1fr]"><dt className="text-muted">{label}</dt><dd className="text-ink">{value}</dd></div>)}
      </dl>
    </div>
  );
}
