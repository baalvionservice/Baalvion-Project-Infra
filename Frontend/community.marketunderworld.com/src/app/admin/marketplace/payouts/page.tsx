import { redirect } from 'next/navigation';

// This screen showed sample records; nothing on it moved real money.
export default function MovedAdminPage() {
  redirect('/admin/seller-payments');
}
