import { AudiencePageView, audienceMetadata } from '../_components/audience-page';

export const metadata = audienceMetadata('developers');

export default function DevelopersPage() {
  return <AudiencePageView id="developers" />;
}
