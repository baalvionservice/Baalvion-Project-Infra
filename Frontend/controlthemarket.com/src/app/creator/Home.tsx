'use client';
// The creator's first screen and the help screen. Every figure here comes from the account or the public rules.
import Link from 'next/link';
import { count, day, PLATFORM_NAMES, rupees, SITE } from '@/lib/site';
import { Load, Notifications } from '@/components/ui';
import { Badge, Card, go, many, PlatformBars, Stats, Todo, Todos, two, useLive } from '@/components/kit';

/** ₹ for 1,000 verified views at a rate quoted per 10,00,000. */
const perThousand = (rate: number) => rupees(rate / 1000);

type Step = { title: string; help: string; state: 'done' | 'wait' | 'todo'; to?: string };

function Checklist({ steps }: { steps: Step[] }) {
  const done = steps.filter((s) => s.state === 'done').length;
  return (
    <Card title="Get ready to earn" help={`${done} of ${steps.length} done`}>
      <div className="bar" aria-hidden="true"><i style={{ width: `${(done * 100) / steps.length}%` }} /></div>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.title} className={s.state}>
            <b aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</b>
            <div>
              <strong>{s.title}</strong>
              <small>{s.help}</small>
              {s.state === 'todo' && s.to && <button type="button" className="back" onClick={() => go(s.to!)}>Do this →</button>}
            </div>
            <span className="visually-hidden">{s.state === 'done' ? 'Done' : s.state === 'wait' ? 'Being checked' : 'Not done'}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function useSteps(profile: any, campaigns: any[] | undefined): Step[] | undefined {
  const account = useLive('/account');
  const accounts = useLive<any[]>(profile ? '/creator/accounts' : null);
  if (!account.data || (profile && (!accounts.data || !campaigns))) return undefined;
  const has = (list: any[] | undefined, key: string, value: string) => Boolean(list?.some((x) => x[key] === value));
  const social = has(accounts.data, 'status', 'verified') ? 'done' : has(accounts.data, 'status', 'pending') ? 'wait' : 'todo';
  const joined = has(campaigns, 'my_status', 'accepted') ? 'done' : has(campaigns, 'my_status', 'applied') ? 'wait' : 'todo';
  const kyc = profile?.kyc_status === 'verified' ? 'done' : profile?.kyc_status === 'submitted' ? 'wait' : 'todo';
  return [
    { title: 'Verify your email', help: 'Open the link we emailed to you.', state: account.data.email_needed ? 'todo' : 'done' },
    { title: 'Create your profile', help: 'Tell brands who you are and what you make.', state: profile ? 'done' : 'todo' },
    { title: 'Add a social account', help: social === 'wait' ? 'Put the code in your bio. We will check it.' : 'Instagram, YouTube, Facebook or TikTok.', state: social, to: profile ? 'accounts' : undefined },
    { title: 'Join a campaign', help: joined === 'wait' ? 'Your application is being reviewed.' : 'Read the brief and apply.', state: joined, to: profile ? 'campaigns' : undefined },
    { title: 'Add payout details', help: kyc === 'wait' ? 'Our finance team is checking them.' : 'UPI or bank account, to receive money.', state: kyc, to: profile ? 'payout' : undefined },
  ];
}

function HowYouEarn() {
  const rules = useLive<{ rate_paise_per_million: number; min_payout_paise: number }>('/public/rules');
  return (
    <Card title="How you earn">
      {rules.data && (
        <>
          <p className="rate">{perThousand(rules.data.rate_paise_per_million)} <span className="sub">per 1,000 verified views, standard rate</span></p>
          <ul className="plain">
            <li>Only approved videos for a campaign you were accepted into are paid.</li>
            <li>Each campaign shows its own rate and rules before you apply.</li>
            <li>Payouts start at {rupees(rules.data.min_payout_paise)}, after the campaign and its dispute window end.</li>
          </ul>
        </>
      )}
      <p className="links"><Link href="/policies/reward-policy">Reward rules</Link><Link href="/policies/content-policy">Content rules</Link></p>
    </Card>
  );
}

function Help() {
  return (
    <Card title="Need help?">
      <p className="quiet">Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a> from the email of your account.</p>
      <p className="quiet">We never ask for your social media password.</p>
      <p className="links"><button type="button" className="back" onClick={() => go('help')}>How it works</button><Link href="/contact">Contact us</Link></p>
    </Card>
  );
}

/** Campaigns anyone can see, for someone who has no profile yet. */
function OpenNow() {
  const q = useLive<any[]>('/public/campaigns');
  return (
    <Card title="Campaigns open now" help="Create your profile to apply.">
      <Load q={q}>{(rows) => {
        const open = rows.filter((c: any) => c.status === 'active');
        return open.length === 0 ? <p className="quiet">Save your profile to see every campaign you can join.</p> : (
          <ul className="list">
            {open.slice(0, 5).map((c: any) => (
              <li key={c.slug}>
                <div>{two(`${c.brand}: ${c.title}`, `${day(c.starts_at)} to ${day(c.ends_at)}`)}</div>
                <Link className="btn small" href={`/campaigns/${c.slug}`}>See brief</Link>
              </li>
            ))}
          </ul>
        );
      }}</Load>
    </Card>
  );
}

/** Someone new: the profile form, with what comes next beside it. */
export function Welcome({ form }: { form: React.ReactNode }) {
  const steps = useSteps(null, undefined);
  return (
    <>
      <div className="welcome">
        <h2>Get paid to post</h2>
        <p>Create your profile, add your social accounts and join a campaign. You are paid for verified views on approved videos.</p>
      </div>
      <div className="two">
        <div>{form}<OpenNow /></div>
        <div>{steps && <Checklist steps={steps} />}<HowYouEarn /><Help /></div>
      </div>
    </>
  );
}

export function Home({ profile, campaigns, queue }: { profile: any; campaigns: any[]; queue: number }) {
  const reach = useLive('/creator/reach');
  const earnings = useLive('/creator/earnings');
  const accounts = useLive<any[]>('/creator/accounts');
  const posts = useLive<any[]>('/creator/posts');
  const offers = useLive<any[]>('/creator/offers');
  const steps = useSteps(profile, campaigns);

  const open = campaigns.filter((c) => !c.my_status);
  const mine = campaigns.filter((c) => c.my_status === 'accepted' && c.status === 'active');
  const todo: Todo[] = [];
  if (accounts.data && accounts.data.length === 0) todo.push({ key: 'add', to: 'accounts', label: 'Add a social account', help: 'You need one to join a campaign.' });
  const unchecked = accounts.data?.filter((a) => a.status === 'pending').length ?? 0;
  if (unchecked) todo.push({ key: 'bio', to: 'accounts', label: 'Put your code in your bio', help: 'We check it, then the account can be used.', n: unchecked });
  if (queue) todo.push({ key: 'queue', to: 'videos', label: 'Videos ready for you to post', help: 'Post them before the time runs out.', n: queue });
  const toAnswer = offers.data?.filter((o) => o.status === 'sent' && !o.expired).length ?? 0;
  if (toAnswer) todo.push({ key: 'offer', to: 'offers', label: 'Offers from brands', help: 'Accept, decline or ask for a different fee.', n: toAnswer });
  const toPost = offers.data?.filter((o) => ['paid', 'changes'].includes(o.status)).length ?? 0;
  if (toPost) todo.push({ key: 'offerpost', to: 'offers', label: 'Offers to deliver', help: 'The brand has paid. Send your post link.', n: toPost });
  if (open.length) todo.push({ key: 'open', to: 'campaigns', label: 'Campaigns you can join', help: 'Read the brief and apply.', n: open.length });
  if (mine.length && !queue) todo.push({ key: 'get', to: 'videos', label: 'Get a video to post', help: `${many(mine.length, 'campaign')} you are in is running.` });
  if (['none', 'rejected'].includes(profile.kyc_status) && earnings.data?.approved_paise > 0) todo.push({ key: 'kyc', to: 'payout', label: 'Add your payout details', help: 'You cannot be paid without them.' });

  return (
    <>
      <div className="welcome hello">
        <div>
          <h2>Welcome, {profile.display_name}</h2>
          <p>@{profile.handle}{profile.categories?.length ? ` · ${profile.categories.join(', ')}` : ''}</p>
        </div>
        <button type="button" className="btn small" onClick={() => go('profile')}>Edit profile</button>
      </div>
      <Notifications />
      <Stats items={[
        ['Verified views', reach.data ? count(reach.data.verified) : '…', reach.data ? many(reach.data.posts, 'post') : ''],
        ['Payable now', earnings.data ? rupees(earnings.data.payable_paise) : '…', earnings.data ? `${rupees(earnings.data.approved_paise)} approved` : ''],
        ['Paid to you', earnings.data ? rupees(earnings.data.paid_paise) : '…', 'all time'],
        ['Campaigns you are in', count(campaigns.filter((c) => c.my_status === 'accepted').length), `${many(open.length, 'campaign')} open to join`],
      ]} />
      <div className="two">
        <div>
          <Todos items={todo} />
          <Card title="Campaigns for you" action={<button type="button" className="btn small" onClick={() => go('campaigns')}>All campaigns</button>}>
            {open.length === 0 ? <p className="quiet">{campaigns.length ? 'You have applied to every open campaign.' : 'No campaigns are open right now. New ones appear here as brands start them.'}</p> : (
              <ul className="list">
                {open.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <div>{two(`${c.brand}: ${c.title}`, `${perThousand(c.rate_paise_per_million)} per 1,000 views · ${c.platforms.map((p: string) => PLATFORM_NAMES[p]).join(', ')} · ends ${day(c.ends_at)}`)}</div>
                    <button type="button" className="btn small" onClick={() => go('campaigns')}>View</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Recent posts" action={<button type="button" className="btn small" onClick={() => go('posts')}>All posts</button>}>
            <Load q={posts}>{(rows) => (rows.length === 0 ? <p className="quiet">No videos submitted yet. After a campaign accepts you, your posts and their rewards show here.</p> : (
              <ul className="list">
                {rows.slice(0, 4).map((p: any) => (
                  <li key={p.id}>
                    <div>{two(p.campaign, `${PLATFORM_NAMES[p.platform]} · ${p.verified_views == null ? 'views not checked yet' : `${count(p.verified_views)} verified views`} · ${rupees(p.earned_paise)}`)}</div>
                    <Badge status={p.status} />
                  </li>
                ))}
              </ul>
            ))}</Load>
          </Card>
          <Card title="Your views by platform" help="Reported is what the platform says. Checked is what our team confirmed.">
            <Load q={reach}>{(r) => <PlatformBars reach={r} />}</Load>
          </Card>
        </div>
        <div>
          {steps && steps.some((s) => s.state !== 'done') && <Checklist steps={steps} />}
          {earnings.data && (
            <Card title="Next payout">
              <p className="rate">{rupees(earnings.data.payable_paise)} <span className="sub">of {rupees(earnings.data.min_payout_paise)} needed</span></p>
              <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (earnings.data.payable_paise * 100) / earnings.data.min_payout_paise)}%` }} /></div>
              <p className="sub">{earnings.data.payable_paise >= earnings.data.min_payout_paise ? 'You have reached the smallest payout.' : 'Smaller balances carry over.'}</p>
              <p className="links"><button type="button" className="back" onClick={() => go('earnings')}>Earnings</button></p>
            </Card>
          )}
          <HowYouEarn />
          <Help />
        </div>
      </div>
    </>
  );
}

const STEPS: [string, string][] = [
  ['Add your account', 'Add the public link of your Instagram, YouTube, Facebook or TikTok. We give you a short code to put in your bio so we know the account is yours.'],
  ['Join a campaign', 'Read the brief, the rate and the rules, then apply. The brand or our team accepts you.'],
  ['Post the video', 'Get a ready video, or publish your own as the brief asks. Label it as advertising.'],
  ['Send the link', 'Submit the post. We review it and check its views.'],
  ['Get paid', 'Approved rewards become payable after the campaign and its dispute window end.'],
];

const QUESTIONS: [string, string][] = [
  ['Is every video I post paid?', 'No. Only videos approved for a campaign you were accepted into, published inside its dates.'],
  ['When can I be paid?', 'After the campaign finishes and its dispute window passes, with enough balance and verified payout details. Smaller balances carry over.'],
  ['My views look wrong. What can I do?', 'Open My posts. Use Report views to send the current figure with a screenshot, or Dispute to ask us to check again.'],
  ['What happens if a reward pool runs out?', 'The campaign stops adding rewards and creators are told.'],
  ['Do you need my social password?', 'No. Never share it with anyone.'],
];

export function HelpScreen() {
  return (
    <div className="two">
      <div>
        <Card title="From joining to payment">
          <ol className="steps">
            {STEPS.map(([title, help], i) => <li key={title}><b aria-hidden="true">{i + 1}</b><div><strong>{title}</strong><small>{help}</small></div></li>)}
          </ol>
        </Card>
        <Card title="Common questions">
          {QUESTIONS.map(([q, a]) => <details key={q} className="qa"><summary>{q}</summary><p>{a}</p></details>)}
        </Card>
      </div>
      <div><HowYouEarn /><Help /></div>
    </div>
  );
}
