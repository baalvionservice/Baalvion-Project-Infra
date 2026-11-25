import { AccountForm } from '@/components/media/AccountForm';

export default function LoginPage() {
  return <AccountForm mode="login" title="Sign in" intro="For creators and brands." next="/account" />;
}
