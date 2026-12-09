'use client';

/**
 * The provider's own payment step, using what the central payment service prepared. Finishing it
 * is not proof of payment: the plan changes only when that service confirms the money.
 */
export interface Started {
  orderId: string;
  provider: 'razorpay' | 'payu' | 'cashfree' | 'paypal';
  providerOrderId: string;
  amount: number;
  currency: string;
  clientParams: Record<string, string>;
}
export type Outcome = 'submitted' | 'leaving' | 'cancelled';

type Ctor = new (options: unknown) => { open(): void; on(event: string, handler: () => void): void };
type Factory = (options: unknown) => { checkout(options: unknown): Promise<unknown> };
const global = () => window as unknown as { Razorpay?: Ctor; Cashfree?: Factory };

function load(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error('The payment page could not be loaded. Nothing was charged.')); };
    document.body.appendChild(script);
  });
}

export async function pay(started: Started, returnUrl: string): Promise<Outcome> {
  const params = started.clientParams;
  if (started.provider === 'razorpay') {
    await load('https://checkout.razorpay.com/v1/checkout.js');
    const Razorpay = global().Razorpay!;
    return new Promise((resolve, reject) => {
      const popup = new Razorpay({
        key: params.key, order_id: params.orderId ?? started.providerOrderId, amount: started.amount, currency: started.currency,
        name: 'Baalvion RankDesk', handler: () => resolve('submitted'), modal: { ondismiss: () => resolve('cancelled') },
      });
      popup.on('payment.failed', () => reject(new Error('The payment did not go through.')));
      popup.open();
    });
  }
  if (started.provider === 'paypal') {
    // Only PayPal's own address is followed, whatever the service says.
    const approve = new URL(params.approveUrl ?? '');
    if (approve.protocol !== 'https:' || !/(^|\.)paypal\.com$/.test(approve.hostname)) throw new Error('PayPal sent an unexpected address. Nothing was charged.');
    window.location.assign(approve.href);
    return 'leaving';
  }
  if (started.provider === 'payu') {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = process.env.NEXT_PUBLIC_PAYU_ACTION_URL || 'https://secure.payu.in/_payment';
    for (const [name, value] of Object.entries({ ...params, surl: returnUrl, furl: returnUrl })) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    return 'leaving';
  }
  await load('https://sdk.cashfree.com/js/v3/cashfree.js');
  await global().Cashfree!({ mode: params.mode === 'sandbox' ? 'sandbox' : 'production' }).checkout({ paymentSessionId: params.paymentSessionId, redirectTarget: '_self' });
  return 'leaving';
}
