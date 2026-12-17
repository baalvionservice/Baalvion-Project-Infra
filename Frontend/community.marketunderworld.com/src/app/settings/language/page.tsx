import { redirect } from 'next/navigation';

// The site is in English only, so there is no language choice to show.
export default function LanguageSettingsPage() {
  redirect('/settings/notifications');
}
