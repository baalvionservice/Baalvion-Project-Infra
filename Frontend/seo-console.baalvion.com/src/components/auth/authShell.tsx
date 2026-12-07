import { LEGAL_ENTITY_NAME } from '@baalvion/company';
import type { ReactNode } from 'react';
import './auth.css';

const CAPABILITIES = ['Check', 'Rank the fixes', 'Approve', 'Confirm', 'AI search access', 'Client reports'];
const CHIPS = ['Site audits', 'Action plan', 'Site map', 'Opportunities', 'AI answers', 'Client reports'];

// A fixed constellation, so the picture is the same on every visit and costs no script.
const NODES: [number, number][] = [[8, 78], [22, 30], [31, 62], [46, 14], [58, 48], [70, 24], [84, 66], [93, 36], [14, 52], [64, 82], [40, 86]];
const EDGES: [number, number][] = [[0, 8], [8, 1], [1, 3], [3, 5], [5, 7], [7, 6], [6, 9], [9, 4], [4, 2], [2, 8], [4, 5], [2, 10], [10, 9], [1, 4]];

function Constellation() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {EDGES.map(([a, b]) => <line key={`${a}-${b}`} className="rk-line" x1={NODES[a]![0]} y1={NODES[a]![1]} x2={NODES[b]![0]} y2={NODES[b]![1]} vectorEffect="non-scaling-stroke" />)}
      {NODES.map(([x, y], i) => <circle key={i} className={`rk-node ${i % 2 ? 'rk-pulse' : ''}`} cx={x} cy={y} r={i % 3 === 0 ? 0.55 : 0.4} />)}
    </svg>
  );
}

function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M20 2.5 35 11v18L20 37.5 5 29V11z" stroke="#60a5fa" strokeWidth="1.6" fill="rgba(37,99,235,0.18)" />
      <path d="M14 27V13h7.4c3 0 4.9 1.7 4.9 4.3 0 2-1.2 3.5-3.2 4L27 27h-3.6l-3.3-5.1H17.4V27zm3.4-8h3.7c1.2 0 1.9-.6 1.9-1.6s-.7-1.5-1.9-1.5h-3.7z" fill="#fff" />
    </svg>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="rk-stage">
      <div className="rk-bg" aria-hidden="true"><div className="rk-glow rk-glow--a" /><div className="rk-glow rk-glow--b" /><div className="rk-grid" /><Constellation /></div>
      <header className="rk-mast">
        <div className="rk-brand"><Mark /><span>Baalvion RankDesk<small>Website checks · Beta</small></span></div>
        <span className="rk-rule" />
        <div className="rk-strip">{CAPABILITIES.map((c) => <span key={c}>{c}</span>)}</div>
      </header>
      <div className="rk-shell">
        <aside className="rk-rail">
          <span className="rk-eyebrow"><span className="rk-live" />RankDesk console</span>
          <h2 className="rk-title">The control room for <em>your websites</em></h2>
          <span className="rk-divider" />
          <p className="rk-lede">Find what holds a website back, approve the fixes in order, and see the next audit confirm they landed. One sign-in, shared with the rest of Baalvion.</p>
          <div className="rk-chips">{CHIPS.map((c) => <span key={c} className="rk-chip">{c}</span>)}</div>
        </aside>
        <main className="rk-main">{children}</main>
      </div>
      <footer className="rk-foot">{LEGAL_ENTITY_NAME} · © {new Date().getFullYear()} · Checks — Fixes — Proof</footer>
    </div>
  );
}

export const MailIcon = () => <svg className="rk-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>;
export const LockIcon = () => <svg className="rk-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>;
export const KeyIcon = () => <svg className="rk-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.5 3 7.8 7.5 9.5 4.5-1.7 7.5-5 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></svg>;
export const ShieldIcon = ({ size = 14 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.5 3 7.8 7.5 9.5 4.5-1.7 7.5-5 7.5-9.5V6z" /></svg>;
export const EyeIcon = ({ off }: { off: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{off ? <><path d="M3 3l18 18" /><path d="M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.8-1.3 2-2.6 3.2M6.5 7.6C4.3 9 2.9 11 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></> : <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>}</svg>;
