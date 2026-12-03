(function () {
  var API = 'https://api.baalvion.com/api/v1/infrastructure/proxy/v1/billing/test-payment';
  var button = document.getElementById('pay');
  var out = document.getElementById('status');
  function say(text) { out.textContent = text; }

  async function accessToken() {
    var renew = async function () {
      var r = await fetch('/auth-bff/refresh', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      return { ok: r.ok, body: await r.json().catch(function () { return {}; }) };
    };
    // Same lock as the main site: the session token is single-use, so only one tab may renew at a time.
    var res = await (navigator.locks ? navigator.locks.request('baalvion-session-refresh', renew) : renew());
    var body = res.body;
    var data = body.data || body;
    var token = data.accessToken || data.token;
    if (!res.ok || !token) throw new Error('Please sign in first, then come back to this page.');
    return token;
  }

  async function call(url, method) {
    var res = await fetch(url, { method: method, headers: { Authorization: 'Bearer ' + (await accessToken()) } });
    var body = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error((body.error && body.error.message) || 'Request failed (' + res.status + ')');
    return body;
  }

  async function waitForWebhook(paymentId) {
    say('Paid. Payment ID: ' + paymentId + '\nWaiting for the webhook…');
    for (var i = 0; i < 12; i++) {
      await new Promise(function (r) { setTimeout(r, 5000); });
      var status = await call(API + '/' + encodeURIComponent(paymentId), 'GET');
      if (status.confirmed) return say('✅ Key and webhook both work.\nPayment ID: ' + paymentId + '\nNow refund the ₹1 from Razorpay.');
    }
    say('⚠️ The payment went through, but no webhook arrived.\nPayment ID: ' + paymentId + '\nCheck the webhook address, its secret and the payment.captured event in Razorpay.');
  }

  button.addEventListener('click', async function () {
    button.disabled = true;
    say('Creating the order…');
    try {
      var order = await call(API, 'POST');
      say(order.live ? 'Opening Razorpay (LIVE key, real money)…' : 'Opening Razorpay (TEST key, no real money)…');
      var checkout = new window.Razorpay({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'Proxy BaalvionStack',
        description: '₹1 payment test',
        handler: function (r) { waitForWebhook(r.razorpay_payment_id).catch(function (e) { say(e.message); }).finally(function () { button.disabled = false; }); },
        modal: { ondismiss: function () { say('Payment window closed.'); button.disabled = false; } }
      });
      checkout.on('payment.failed', function (r) { say('Payment failed: ' + ((r.error && r.error.description) || 'unknown reason')); });
      checkout.open();
    } catch (e) {
      say(e.message);
      button.disabled = false;
    }
  });
})();
