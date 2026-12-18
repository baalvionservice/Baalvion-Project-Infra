import Link from "next/link";
export default function NotFound() {
  return (<main className="sec"><h1>Page not found</h1><p>That page has moved or doesn’t exist.</p><Link href="/" className="btn">Back to home</Link></main>);
}
