import { Legal } from '@/components/legal';
import { meta } from '@/lib/site';

export const metadata = meta('/privacy', 'Privacy notice', 'What we collect when you run a free check or hold an account, why we keep it, who receives it, and how long we keep it.');

// Keep this true to what the service stores. Change the two together.
export default function PrivacyPage() {
  return <Legal path="/privacy" title="Privacy notice" sections={[
    ['The free check', ['We read the page you name and its robots.txt, and keep the result so the report can be opened again. A report can be seen by anyone who has its address. We keep it for 90 days.', 'To limit how often the free check is used, we keep a one-way keyed code made from your network address. We do not keep the address itself with the report.']],
    ['A check form on another company’s website', ['If you enter your email on such a form and agree, that company receives your email, the address you checked and the result, and may contact you. It is shown on the form before you agree. That company is responsible for what it does next; you can ask it, or us, to delete the entry.']],
    ['Your account', ['We keep your name, business name, email and sign-in records. Passwords are stored only in scrambled form. We keep your websites, audit results, issues, notes and payment records while your account exists. Payment records are kept as long as tax law requires.']],
    ['Emails', ['We email members of a workspace about their websites and plan. Alerts and monthly summaries can be switched off on the Team page.']],
    ['Cookies and browser storage', ['Cookies keep you signed in and protect forms. Your browser also remembers which workspace you were looking at. We use no advertising cookies.']],
    ['Others who receive data', ['Payment providers receive what is needed to take your payment; we never see card numbers. Where a feature uses Google, Bing, a keyword data provider or an AI provider, the website address or page text needed for that request is sent to it.']],
    ['Your choices', ['You can ask us what we hold about you, to correct it or to delete it. Use the support button or write to the address above.']],
  ]} />;
}
