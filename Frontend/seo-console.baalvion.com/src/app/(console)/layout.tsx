import { SignedIn } from '@/components/gate';
import { Shell } from '@/components/shell';

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return <SignedIn><Shell>{children}</Shell></SignedIn>;
}
