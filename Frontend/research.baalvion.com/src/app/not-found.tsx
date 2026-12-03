import Link from 'next/link';
import { T } from '@/components/I18n';
import { SearchForm } from '@/components/SearchForm';

export default function NotFound() {
  return (
    <div className="center-page">
      <p className="kicker">404</p>
      <h1><T k="nf.title" /></h1>
      <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto' }}><T k="nf.body" /></p>
      <div style={{ width: 'min(680px, 90vw)', margin: '8px auto 0' }}><SearchForm compact /></div>
      <p><Link href="/" className="btn"><T k="nf.home" /></Link></p>
    </div>
  );
}
