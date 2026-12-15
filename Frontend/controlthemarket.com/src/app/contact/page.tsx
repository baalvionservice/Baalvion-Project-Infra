import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { ContactForm } from './ContactForm';

export const metadata = meta('Contact and support', 'Ask about running a campaign, joining as a creator, your account or your data.', '/contact');

export default function Contact() {
  return (
    <Page trail={[['Contact', '/contact']]}>
      <h1>Contact and support</h1>
      <p className="lead">Use the form, or email <a href={`mailto:${SITE.email}`}>{SITE.email}</a>{SITE.phone && <>, or call <a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a></>}.</p>
      <ContactForm />
    </Page>
  );
}
