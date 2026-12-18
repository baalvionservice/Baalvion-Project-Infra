"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon, { type IconName } from "./Icon";
import { brand } from "@/content";

export type NavItem = { id: string; label: string; icon: IconName; badge?: number; group?: string };

// The frame for both dashboards: a fixed sidebar on the left, a slim top bar, and the section on the right.
// On a phone the sidebar becomes a drawer behind a menu button.
export default function PanelShell({ panel, items, active, user, badge, onSignOut, heading, sub, actions, notice, onNoticeClear, children }: {
  panel: string; items: NavItem[]; active: string; user: string; badge: string; onSignOut: () => void;
  heading: string; sub?: string; actions?: React.ReactNode; notice?: string; onNoticeClear?: () => void; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { document.body.classList.toggle("pn-lock", open); return () => document.body.classList.remove("pn-lock"); }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menuBtn.current?.focus(); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => onNoticeClear?.(), 6000); return () => clearTimeout(t); }, [notice, onNoticeClear]);
  useEffect(() => { document.body.classList.add("pn-body"); return () => document.body.classList.remove("pn-body"); }, []);
  useEffect(() => { document.title = `${heading} — ${panel} — Baalvion Jets`; }, [heading, panel]);

  let lastGroup = "";
  return (<div className="pn">
    <a className="pn-skip" href="#pn-main">Skip to content</a>
    <aside className={"pn-side" + (open ? " open" : "")} aria-label={panel + " navigation"}>
      <div className="pn-brand"><Link href="/" className="pn-logo" aria-label="Baalvion Jets home">{brand.name}</Link><span className="pn-panel">{panel}</span>
        <button className="pn-x" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button></div>
      <nav className="pn-nav">
        {items.map(it => { const head = it.group && it.group !== lastGroup ? (lastGroup = it.group) : null;
          return (<div key={it.id}>{head && <p className="pn-group">{head}</p>}
            <a className="pn-link" href={"#" + it.id} aria-current={active === it.id ? "page" : undefined} onClick={() => setOpen(false)}>
              <Icon name={it.icon} /><span>{it.label}</span>{it.badge ? <span className="pn-badge" aria-label={`${it.badge} need attention`}>{it.badge > 99 ? "99+" : it.badge}</span> : null}</a></div>); })}
      </nav>
      <div className="pn-foot">
        <div className="pn-user"><span className="pn-av" aria-hidden="true">{user.slice(0, 1).toUpperCase()}</span><div><b title={user}>{user}</b><span className="pill ok">{badge}</span></div></div>
        <Link className="pn-link sm" href="/"><Icon name="site" /><span>Back to the website</span></Link>
        <button className="pn-link sm" onClick={onSignOut}><Icon name="logout" /><span>Sign out</span></button>
      </div>
    </aside>
    {open && <div className="pn-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
    <div className="pn-main">
      <header className="pn-top">
        <button ref={menuBtn} className="pn-burger" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}><Icon name="menu" /></button>
        <div className="pn-title"><h1>{heading}</h1>{sub && <p>{sub}</p>}</div>
        <div className="pn-actions">{actions}</div>
      </header>
      <main id="pn-main" className="pn-content" tabIndex={-1}>{children}</main>
    </div>
    {notice && <div className="pn-toast" role="status" aria-live="polite"><span>{notice}</span><button onClick={onNoticeClear} aria-label="Dismiss message"><Icon name="close" size={16} /></button></div>}
  </div>);
}

// Shown while signing in or loading: the same dark frame, no sidebar yet.
export function PanelFrame({ children }: { children: React.ReactNode }) {
  useEffect(() => { document.body.classList.add("pn-body"); return () => document.body.classList.remove("pn-body"); }, []);
  return (<div className="pn-gate"><Link href="/" className="pn-logo">{brand.name}</Link><div className="pn-gatebox">{children}</div>
    <Link href="/" className="muted" style={{ fontSize: 14 }}>← Back to the website</Link></div>);
}
