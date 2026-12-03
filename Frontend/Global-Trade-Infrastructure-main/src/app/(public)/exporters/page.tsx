import { AudiencePageView, audienceMetadata } from '../_components/audience-page';

export const metadata = audienceMetadata('exporters');

export default function ExportersPage() {
  return <AudiencePageView id="exporters" />;
}
