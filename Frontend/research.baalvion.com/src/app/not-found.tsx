import Link from 'next/link';
import { SearchForm } from '@/components/SearchForm';

export default function NotFound() {
  return (
    <div className="center-page">
      <p className="kicker">404</p>
      <h1>That page does not exist</h1>
      <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto' }}>The link may be old or mistyped. Search for a keyword instead, or go back to the start.</p>
      <div style={{ width: 'min(680px, 90vw)', margin: '8px auto 0' }}><SearchForm compact /></div>
      <p><Link href="/" className="btn">Back to the home page</Link></p>
    </div>
  );
}
