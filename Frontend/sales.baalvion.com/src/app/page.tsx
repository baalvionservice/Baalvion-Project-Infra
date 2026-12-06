import Link from 'next/link';
import { BookingForm } from '@/components/landing/bookingForm';
import { PRODUCT } from '@/lib/text';

export const metadata = { title: { absolute: `${PRODUCT} · An assistant for your business phone` } };

const JOBS: [string, string][] = [
  ['Answers', 'Replies to callers from the information you give it. If it does not know, it says so and takes a message.'],
  ['Books', 'Offers only free times from your calendar and writes the booking down.'],
  ['Passes messages', 'Keeps what the caller wanted in one list, with urgent ones on top.'],
  ['Calls back', 'When you cannot keep a time, you ask it to ring those people and agree another.'],
  ['Reports', 'Shows you each day: calls, bookings, messages and the questions it could not answer.'],
];

const BUSINESSES: [string, string, string][] = [
  ['Dentists and clinics', '“Can I come tomorrow morning?”', 'Appointments, fees and timings, urgent messages to your staff. It gives no medical advice.'],
  ['Real estate developers', '“What does a two bedroom flat cost?”', 'Project questions, site visit booking and following up the people who agreed to be called.'],
  ['Car and bike dealers', '“When can I bring it for service?”', 'Service and test-drive requests, noted with the caller’s number.'],
  ['Schools and coaching', '“Are admissions open?”', 'Admission questions, visit times and call-back requests.'],
  ['Online shops', '“I want to ask about my order.”', 'Common questions answered, the rest passed to your team.'],
  ['Any busy phone', '“Is someone there?”', 'A receptionist set up around what your business tells it.'],
];

const STEPS: [string, string][] = [
  ['You send the form', 'It takes a minute. You pay nothing.'],
  ['We call and show you', 'You see it set up for a business like yours and ask what you want.'],
  ['You decide', 'Price, any advance and when it can be refunded are given to you in writing before you pay anything.'],
  ['We set it up', 'We add your information and calendar. You read and approve it before it is used.'],
];

const heading = 'text-[28px] leading-tight sm:text-[34px]';
const rule = <span aria-hidden="true" className="mt-3 block h-[2px] w-12 bg-gold" />;

export default function Home() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <span className="font-display text-[19px] text-ink">{PRODUCT}</span>
          <nav aria-label="Main" className="flex items-center gap-5 text-[13.5px] font-medium">
            <a href="#book" className="link">Book</a>
            <Link href="/accounts" className="link">Sign in</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-5 py-14 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <h1 className="text-[38px] leading-[1.1] tracking-[-0.015em] sm:text-[52px]">An assistant for your business phone.</h1>
            <p className="mt-5 max-w-xl text-[17px]">
              For businesses that get more calls than their staff can handle. It is built to answer, book a time, take a message
              and tell you what happened.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <a href="#book" className="inline-flex min-h-11 items-center rounded-md border border-accent bg-accent px-6 font-semibold text-[#04120b] shadow-card hover:bg-deep">Book yours</a>
              <a href="#businesses" className="link">See if it fits your business</a>
            </div>
            <p className="mt-6 max-w-xl border-l-[3px] border-gold pl-4 text-[13.5px] text-muted">
              Where we are today: you can book now. Answering real phone calls is still being connected, and we will tell you
              the date for your business before you pay anything.
            </p>
          </div>
          <figure className="panel">
            <figcaption className="panel-title">What you would see<span className="block font-sans text-[12.5px] font-normal text-muted">An invented example</span></figcaption>
            <ul className="divide-y divide-line">
              <li className="px-5 py-4"><span className="name">9:12 · Booked</span><span className="block">Cleaning, tomorrow at 10:30.</span></li>
              <li className="border-l-[3px] border-l-danger px-5 py-4"><span className="name">9:40 · Urgent message</span><span className="block">Tooth pain since last night. Please call.</span></li>
              <li className="px-5 py-4"><span className="name">10:05 · Could not answer</span><span className="block">“Do you treat children under five?”</span></li>
            </ul>
          </figure>
        </section>

        <section aria-labelledby="does" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-5xl px-5 py-14">
            <h2 id="does" className={heading}>What it does</h2>
            {rule}
            <dl className="mt-8 divide-y divide-line border-y border-line">
              {JOBS.map(([job, detail]) => (
                <div key={job} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr]">
                  <dt className="name">{job}</dt>
                  <dd>{detail}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 max-w-2xl text-[13.5px] text-muted">
              It introduces itself by the name you choose, in Hindi, English or a mix of both. If a caller asks, it says it is an
              automated assistant. It stops calling anyone who asks it to stop.
            </p>
          </div>
        </section>

        <section id="businesses" aria-labelledby="who" className="mx-auto max-w-5xl scroll-mt-4 px-5 py-14">
          <h2 id="who" className={heading}>One platform, many kinds of business</h2>
          {rule}
          <ul className="mt-8 grid gap-x-10 sm:grid-cols-2">
            {BUSINESSES.map(([name, question, help]) => (
              <li key={name} className="border-t border-line py-5">
                <h3 className="text-[20px]">{name}</h3>
                <p className="mt-1 font-display italic text-warn">{question}</p>
                <p className="mt-2">{help}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how" className="border-y border-line bg-sand">
          <div className="mx-auto max-w-5xl px-5 py-14">
            <h2 id="how" className={heading}>How booking works</h2>
            {rule}
            <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([step, detail], i) => (
                <li key={step}>
                  <span className="font-display text-[30px] text-gold">{i + 1}</span>
                  <h3 className="mt-1 text-[19px]">{step}</h3>
                  <p className="mt-1">{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="book" aria-labelledby="booking" className="mx-auto max-w-3xl scroll-mt-4 px-5 py-14">
          <h2 id="booking" className={heading}>Book yours</h2>
          {rule}
          <div className="panel mt-8 p-5 sm:p-7"><BookingForm /></div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <p className="mx-auto max-w-5xl px-5 py-6 text-[13px] text-muted">{PRODUCT} is a product of Baalvion Industries Private Limited.</p>
      </footer>
    </>
  );
}
