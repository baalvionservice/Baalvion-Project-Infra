// Where PayU and Cashfree send the buyer back. PayU posts a form, so this turns either kind of visit into an ordinary page load.
// Nothing in it is trusted: the plan page asks the service, which asks the payment service.
function back(request: Request) {
  const order = new URL(request.url).searchParams.get('order') ?? '';
  return new Response(null, { status: 303, headers: { Location: /^\d{1,10}$/.test(order) ? `/plan?order=${order}` : '/plan', 'Cache-Control': 'no-store' } });
}

export const GET = back;
export const POST = back;
