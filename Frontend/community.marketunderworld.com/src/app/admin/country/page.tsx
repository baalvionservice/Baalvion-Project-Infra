import { redirect } from 'next/navigation';

// There is no country dashboard: the old screen showed sample people and figures.
export default function CountryDashboard() {
  redirect('/admin');
}
