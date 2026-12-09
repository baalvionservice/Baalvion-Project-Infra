import { AudiencePageView, audienceMetadata } from '../_components/audience-page';

export const metadata = audienceMetadata('traders');

export default function ExportersPage() {
  return <AudiencePageView id="traders" />;
}
