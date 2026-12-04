'use client';

import { useEffect, useState } from 'react';
import { fetchData, fetchPage, listStaff, type Health, type Me } from '@/lib/api';
import { TASKS, type Screen, type View } from '@/lib/nav';
import { Icon } from './ui/icons';
import { PageHeader } from './ui/kit';

type State = 'done' | 'todo' | 'info';

interface Step {
  title: string;
  state: State;
  detail: string;
  view?: View;
}

const STATE_LABEL: Record<State, string> = { done: 'Done', todo: 'To do', info: 'Good to know' };

/** Plain-language map of the panel: what is left to set up, common jobs, and what every screen is for. */
export function Guide({ me, screens, open }: { me: Me; screens: Screen[]; open: (view: View) => void }) {
  const can = (permission: string) => me.permissions.includes(permission);
  const [steps, setSteps] = useState<Step[] | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const [health, staff, teams, tests] = await Promise.all([
        can('health.read') ? fetchData<Health>('health').catch(() => null) : null,
        can('staff.manage') ? listStaff().catch(() => null) : null,
        can('region.read') ? fetchData<{ teams: unknown[] }>('teams').catch(() => null) : null,
        can('creator.read') ? fetchPage('/brand-bff/media-creators?q=test&limit=5').catch(() => null) : null,
      ]);
      const on = (name: string) => health?.integrations[name];
      const list: Step[] = [
        { title: 'Your sign-in', state: 'info', view: 'security', detail: 'Check where you are signed in and sign out anything you do not recognise. Everyone you add must use two-factor sign-in.' },
      ];
      if (staff) list.push(staff.some((s) => s.active)
        ? { title: 'Your team', state: 'done', view: 'team', detail: `${staff.filter((s) => s.active).length} staff member(s) have access.` }
        : { title: 'Add your team', state: 'todo', view: 'team', detail: 'Nobody else has access yet. Add staff and give each person only the role they need.' });
      if (teams) list.push(teams.teams.length
        ? { title: 'Regional teams', state: 'done', view: 'regions', detail: `${teams.teams.length} team(s) share the countries.` }
        : { title: 'Regional teams', state: 'todo', view: 'regions', detail: 'Optional: once you have staff in several regions, give each team its countries.' });
      if (health) {
        list.push(on('email_sending') === 'on'
          ? { title: 'Email sending', state: 'done', view: 'outbox', detail: 'The system can email creators and brands.' }
          : { title: 'Email sending', state: 'todo', view: 'outbox', detail: 'Emails are only recorded, not sent. Ask the developer to switch sending on.' });
        list.push(on('youtube_sign_in') === 'configured'
          ? { title: 'YouTube sign-in for creators', state: 'done', view: 'network', detail: 'Creators can prove they own a channel by signing in with Google.' }
          : { title: 'YouTube sign-in for creators', state: 'todo', view: 'network', detail: 'Not set up yet. Until then, creators prove ownership with a code in their channel description.' });
        list.push(on('youtube_public_figures') === 'configured'
          ? { title: 'YouTube public figures', state: 'done', view: 'network', detail: 'Subscriber and view counts are read from YouTube.' }
          : { title: 'YouTube public figures', state: 'todo', view: 'network', detail: 'Not set up yet, so channel numbers are not filled in automatically.' });
        list.push({ title: 'YouTube CMS (MCN partner access)', state: 'info', view: 'network', detail: 'Granted by YouTube only after it approves Baalvion as a network. Until then, channels are managed here and revenue is recorded by hand.' });
        list.push({ title: 'Payments', state: 'info', view: 'finance', detail: 'Payouts are prepared and recorded here; the money itself is sent from your bank. Nothing is paid automatically.' });
      }
      if (tests && tests.rows.length) list.push({ title: 'Test records', state: 'todo', view: 'creators', detail: `${tests.total} creator record(s) with "test" in the name are still in the list. Archive them before real creators join.` });
      if (live) setSteps(list);
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const visible = new Set(screens.map((s) => s.view));
  const tasks = TASKS.filter((t) => visible.has(t.view));
  const groups = [...new Set(screens.map((s) => s.group))];
  const todo = steps?.filter((s) => s.state === 'todo').length ?? 0;

  return (
    <div className="guide">
      <PageHeader title="Guide" description="How this panel is organised, the jobs people do most, and what is left to set up. Press Ctrl K anywhere to search." />

      {steps && steps.length > 0 && (
        <section className="card guide-setup">
          <h2>Set up your network {todo > 0 && <small>{todo} to do</small>}</h2>
          <ul>
            {steps.map((step) => (
              <li key={step.title} className={step.state}>
                <span className="mark" aria-hidden="true">{step.state === 'done' ? <Icon name="check" size={14} /> : step.state === 'todo' ? '!' : 'i'}</span>
                <div>
                  <b>{step.title}</b> <span className={`tag ${step.state}`}>{STATE_LABEL[step.state]}</span>
                  <p>{step.detail}</p>
                </div>
                {step.view && visible.has(step.view) && <button onClick={() => open(step.view!)}>Open</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>I want to…</h2>
        <div className="guide-tasks">
          {tasks.map((task) => (
            <button key={task.label} onClick={() => open(task.view)}>
              <b>{task.label}</b>
              <span>{task.how}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Every screen</h2>
        {groups.map((group) => (
          <div key={group} className="guide-group">
            <h3>{group}</h3>
            <ul>
              {screens.filter((s) => s.group === group).map((s) => (
                <li key={s.view}>
                  <button className="link" onClick={() => open(s.view)}><Icon name={s.icon} size={15} /> {s.label}</button>
                  <span>{s.about}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
