import { redirect } from 'next/navigation';

// The old screen showed a sample store with invented sales. Real store orders live here.
export default function SellerDashboard() {
  redirect('/admin/orders');
}
