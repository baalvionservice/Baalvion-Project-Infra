import { SchemaTool } from './tool';
import { meta } from '@/lib/site';

export const metadata = meta('/tools/local-business-schema', 'Local business structured data generator', 'Make LocalBusiness structured data for your website: address, phone, opening hours and map position. Free, in your browser.');

export default function Page() {
  return (
    <div className="space-y-6">
      <header className="max-w-2xl"><h1 className="text-[32px]">Local business structured data</h1><p className="mt-2 text-muted">Fill in your details and get the code that describes your business to search engines.</p></header>
      <SchemaTool />
    </div>
  );
}
