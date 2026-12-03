import { AudiencePageView, audienceMetadata } from '../_components/audience-page';

export const metadata = audienceMetadata('brokers');

export default function CustomsBrokersPage() {
  return <AudiencePageView id="brokers" />;
}
