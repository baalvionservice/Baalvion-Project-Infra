'use client';

interface RazorpayResponse { razorpay_payment_id: string; razorpay_order_id?: string; razorpay_subscription_id?: string; razorpay_signature: string }
interface RazorpayOptions {
  key: string; name: string; description?: string; order_id?: string; subscription_id?: string; amount?: number; currency?: string;
  theme?: { color?: string }; handler: (r: RazorpayResponse) => void; modal?: { ondismiss?: () => void };
}
declare global { interface Window { Razorpay?: new (o: RazorpayOptions) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

let loading: Promise<void> | null = null;
function load() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('Checkout could not load.')); };
    document.head.appendChild(s);
  });
  return loading;
}

// Resolves with the browser-side result. The server verifies it with Razorpay before anything is granted.
export async function openCheckout(opts: Omit<RazorpayOptions, 'handler' | 'modal' | 'name' | 'theme'>): Promise<RazorpayResponse | null> {
  await load();
  return new Promise((resolve, reject) => {
    // A failed attempt is not the end: checkout stays open and the customer may try another way.
    // Giving up here would throw away a later success.
    let failure: string | null = null;
    const rz = new window.Razorpay!({
      ...opts, name: 'Baalvion AI', theme: { color: '#ff5b1a' },
      handler: (r) => resolve(r),
      modal: { ondismiss: () => (failure ? reject(new Error(failure)) : resolve(null)) },
    });
    rz.on('payment.failed', (r) => { failure = r.error?.description ?? 'The payment failed.'; });
    rz.open();
  });
}
