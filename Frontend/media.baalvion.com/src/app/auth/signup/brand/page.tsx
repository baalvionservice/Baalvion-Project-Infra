import { AccountForm } from '@/components/media/AccountForm';

export default function BrandSignupPage() {
  return <AccountForm mode="signup" title="Register your brand" intro="Create your account, then tell us about your company. We verify each one." next="/brand-hub" />;
}
