import Link from 'next/link';
import { Page } from '@/components/Chrome';

export default function NotFound() {
  return (
    <Page>
      <h1>Page not found</h1>
      <p className="lead">The page you asked for does not exist or has moved.</p>
      <Link className="btn primary" href="/">Go to the home page</Link>
    </Page>
  );
}
