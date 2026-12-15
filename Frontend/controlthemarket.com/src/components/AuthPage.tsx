import Link from 'next/link';
import { Page } from './Chrome';
import { Login, Register } from './AuthForms';

const ROLES = {
  creator: {
    path: '/creator', tag: 'For creators', other: 'brand', otherText: 'Are you a brand?',
    signin: 'Creator sign in', register: 'Create your creator account',
    pitch: 'Get paid for campaign videos that are watched.',
    points: ['Join campaigns and read the rate before you apply.', 'Post approved videos on your own accounts.', 'Earn for verified views, ₹10 per 1,000 at the standard rate.'],
    choose: 'I make videos and want to earn.',
  },
  brand: {
    path: '/brand', tag: 'For brands', other: 'creator', otherText: 'Are you a creator?',
    signin: 'Brand sign in', register: 'Create your brand account',
    pitch: 'Send one video and get it seen.',
    points: ['Tell us your platforms and budget.', 'We reply with a price before anything is charged.', 'See the views our team has checked for every campaign.'],
    choose: 'I have a product or video to promote.',
  },
} as const;

type Mode = 'signin' | 'register';
const address = (mode: Mode, path: string) => `/${mode === 'signin' ? 'login' : 'register'}?next=${path}`;

/** Sign in and sign up, one look for creators and another for brands. `next` is where the person was heading. */
export function AuthPage({ mode, next }: { mode: Mode; next?: string }) {
  const Fields = mode === 'signin' ? Login : Register;
  const title = mode === 'signin' ? 'Sign in' : 'Create your account';
  if (next === '/admin' || next === '/affiliate') return <Page><h1>{title}</h1><Fields /></Page>;

  const role = next === '/brand' ? ROLES.brand : next === '/creator' ? ROLES.creator : null;
  if (!role) {
    return (
      <Page>
        <h1>{title}</h1>
        <p className="muted">Which one are you?</p>
        <div className="choose">
          {Object.values(ROLES).map((r) => (
            <Link key={r.path} href={address(mode, r.path)} className={`card pick ${r.path === '/brand' ? 'for-brand' : ''}`}>
              <strong>{r.path === '/brand' ? 'Brand' : 'Creator'}</strong>
              <span>{r.choose}</span>
              <em>{mode === 'signin' ? 'Sign in' : 'Sign up'} →</em>
            </Link>
          ))}
        </div>
      </Page>
    );
  }
  return (
    <Page>
      <div className={`auth ${role === ROLES.brand ? 'for-brand' : ''}`}>
        <aside>
          <p className="kicker">{role.tag}</p>
          <p className="pitch">{role.pitch}</p>
          <ul>{role.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </aside>
        <section className="card">
          <h1>{mode === 'signin' ? role.signin : role.register}</h1>
          <Fields />
          <p className="muted small">{role.otherText} <Link href={address(mode, ROLES[role.other].path)}>Go to the {role.other} page</Link></p>
        </section>
      </div>
    </Page>
  );
}
