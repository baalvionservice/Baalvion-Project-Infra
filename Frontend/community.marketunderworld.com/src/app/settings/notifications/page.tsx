import Link from 'next/link';
import { Bell } from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { NexusCard } from '@/components/ui/nexus-card';
import { NexusButton } from '@/components/ui/nexus-button';

export default function NotificationSettings() {
  return (
    <div className="min-h-screen bg-[#0A0A0F] text-white">
      <Navbar />

      <main className="container mx-auto pt-44 pb-32 px-8 max-w-3xl space-y-10">
        <header className="space-y-4">
          <div className="flex items-center gap-3 text-blue-400 font-bold text-sm uppercase tracking-widest">
            <Bell className="w-4 h-4" /> Settings
          </div>
          <h1 className="text-4xl font-bold tracking-tight">Notifications</h1>
          <p className="text-gray-500 text-lg">
            Updates about your bookings, applications and other activity appear in the notification centre and under the bell icon.
          </p>
        </header>

        <NexusCard className="p-8 space-y-4 border-white/5 bg-white/[0.02]">
          <p className="text-gray-400">There are no notification choices to change yet. Your account details are on your profile.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/notifications"><NexusButton>Open notifications</NexusButton></Link>
            <Link href="/dashboard#profile"><NexusButton variant="outline" className="border-white/10">Your profile</NexusButton></Link>
          </div>
        </NexusCard>
      </main>

      <Footer />
    </div>
  );
}
