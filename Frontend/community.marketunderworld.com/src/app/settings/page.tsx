import { redirect } from 'next/navigation';

// No index page of its own: send visitors to the section's main page instead of a 404.
export default function Page() {
  redirect('/settings/notifications');
}
