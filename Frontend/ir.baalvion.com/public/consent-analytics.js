/*
 * Google Analytics for every Baalvion public site, only after the visitor accepts.
 *
 * Source: scripts/analytics/consent-analytics.js. Each app serves a copy from its public
 * folder; edit the source and run `node scripts/analytics/sync.mjs`.
 *
 * <script src="/consent-analytics.js" defer
 *         data-ads="ca-pub-..."      AdSense account: ads also wait for the visitor to accept
 *         data-privacy="/privacy"     link shown in the banner
 *         data-banner="off"           the site has its own banner, which calls baalvionConsent.set()
 *         data-private="/x,/y"></script>  extra paths that are never measured
 */
(function () {
  'use strict';

  // One GA4 property per domain; its subdomains share it unless SITES gives them their own.
  // Any other host is not measured.
  var IDS = {
    'baalvion.com': 'G-N9DJLXBZ1Z',
    'marketunderworld.com': 'G-Q8XYSQ5THP',
    'baalvionstack.com': 'G-84WB216H1C',
    'lawelitenetwork.com': 'G-YDEXLY25XW',
    'amarisemaisonavenue.com': 'G-LRPS70VSD4',
    'imperialpedia.com': 'G-5WVH95P61Z',
    'controlthemarket.com': 'G-GKXQTH8BN0'
  };

  // Subdomains that are a business of their own get their own property.
  var SITES = {
    'community.marketunderworld.com': 'G-74LQBGGJ7B', // Hell Road
    'forum.marketunderworld.com': 'G-74LQBGGJ7B', // Hell Road
    'trade.baalvion.com': 'G-0QK9GBLFD9',
    'research.baalvion.com': 'G-GJFW0QQ364',
    'proxy.baalvionstack.com': 'G-KSTCR2VL43',
    'mining.baalvion.com': 'G-XGZ677M4S3'
  };

  var host = location.hostname;
  var domain = Object.keys(IDS).filter(function (d) {
    return host === d || host.slice(-d.length - 1) === '.' + d;
  })[0];
  if (!domain || /^(admin|auth|creators|brands)\./.test(host) || window.baalvionConsent) return;

  var id = SITES[host.replace(/^www\./, '')] || IDS[domain];
  var tag = document.currentScript;
  var option = function (name) { return (tag && tag.getAttribute('data-' + name)) || ''; };
  var ads = option('ads');
  // Sites with ads keep their own record, so a yes to analytics alone never switches ads on.
  var COOKIE = ads ? 'bv_analytics_ads' : 'bv_analytics';

  // Account pages are never measured: their addresses can carry sign-in and reset tokens.
  var PRIVATE = ['/admin', '/auth', '/login', '/signin', '/sign-in', '/signup', '/sign-up', '/register',
    '/account', '/dashboard', '/app', '/reset-password', '/forgot-password', '/verify', '/verify-email']
    .concat(option('private').split(',').filter(Boolean));

  function isPrivate(url) {
    // A leading language or country segment (/en/login, /us/account) does not make a page public.
    var path = url.pathname.replace(/^\/[a-z]{2}(-[a-z]{2})?(?=\/)/i, '');
    return PRIVATE.some(function (p) { return path === p || path.indexOf(p + '/') === 0; }) ||
      /[?&#](token|code|email|key|secret|otp|session|access_token|id_token)=/i.test(url.search + url.hash);
  }

  function choice() {
    var m = document.cookie.match(new RegExp('(?:^|; )' + COOKIE + '=(yes|no)'));
    return m ? m[1] : null;
  }

  function remember(value) {
    document.cookie = COOKIE + '=' + value + '; Max-Age=15552000; Path=/; Domain=' + domain + '; SameSite=Lax; Secure';
  }

  var loaded = false;

  function gtag() {
    // gtag.js reads the arguments object itself; an array copy is ignored.
    window.dataLayer.push(arguments);
  }

  var adsLoaded = false;

  function loadAds() {
    if (!ads || adsLoaded) return;
    adsLoaded = true;
    var script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads);
    document.head.appendChild(script);
  }

  function apply(url) {
    var off = choice() !== 'yes' || isPrivate(url || location);
    window['ga-disable-' + id] = off;
    if (off) return;
    loadAds();
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(script);
    gtag('js', new Date());
    var settings = { allow_google_signals: false, allow_ad_personalization_signals: false };
    if (document.referrer && isPrivate(new URL(document.referrer))) settings.page_referrer = location.origin + '/';
    gtag('config', id, settings);
  }

  // Page changes inside an app are counted by GA's own history tracking. This runs first,
  // so a move to a private page switches measurement off before GA sees it.
  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function (state, title, url) {
      if (url) apply(new URL(url, location.href));
      return original.apply(this, arguments);
    };
  });
  window.addEventListener('popstate', function () { apply(); });

  function forget() {
    document.cookie.split('; ').forEach(function (c) {
      var name = c.split('=')[0];
      if (name !== '_ga' && name.indexOf('_ga_') !== 0) return;
      ['', '; Domain=' + domain].forEach(function (d) {
        document.cookie = name + '=; Max-Age=0; Path=/' + d;
      });
    });
  }

  var box = null;

  function close() {
    if (box) box.remove();
    box = null;
  }

  function set(accepted) {
    remember(accepted ? 'yes' : 'no');
    close();
    apply();
    if (!accepted) forget();
  }

  function el(name, style, text) {
    var node = document.createElement(name);
    node.style.cssText = style;
    if (text) node.textContent = text;
    return node;
  }

  function open() {
    if (box || !document.body) return;
    box = el('section', 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:640px;margin:0 auto;' +
      'padding:16px 18px;border-radius:12px;background:#fff;color:#111827;border:1px solid #d1d5db;' +
      'box-shadow:0 12px 32px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;text-align:left');
    box.setAttribute('aria-label', 'Analytics choice');
    var text = el('p', 'margin:0 0 12px;color:#111827', (ads
      ? 'May we use Google Analytics to count visits, and Google AdSense to show ads? Both set cookies. '
      : 'May we use Google Analytics to count visits and see which pages help? ') +
      'Nothing is loaded unless you accept. ');
    var link = el('a', 'color:#111827;text-decoration:underline', 'Privacy policy');
    link.href = option('privacy') || '/privacy';
    text.appendChild(link);
    box.appendChild(text);
    var row = el('div', 'display:flex;gap:10px;flex-wrap:wrap');
    // Both answers look the same, so refusing is as easy as accepting.
    [['Accept', true], ['Reject', false]].forEach(function (b) {
      var button = el('button', 'min-width:110px;padding:9px 18px;border-radius:8px;border:1px solid #111827;' +
        'background:#fff;color:#111827;font:600 14px system-ui,sans-serif;cursor:pointer', b[0]);
      button.type = 'button';
      button.addEventListener('click', function () { set(b[1]); });
      row.appendChild(button);
    });
    box.appendChild(row);
    document.body.appendChild(box);
  }

  // Key actions, such as a request that was sent. Dropped unless the visitor accepted and
  // the page is a public one. Never pass names, emails, phone numbers or typed text.
  function track(name, params) {
    if (!loaded || window['ga-disable-' + id]) return;
    gtag('event', name, params || {});
  }

  window.baalvionConsent = { set: set, open: open, choice: choice, track: track };

  // "Cookie settings" links reopen the banner: <a href="#cookie-settings">.
  document.addEventListener('click', function (event) {
    var target = event.target.closest && event.target.closest('a[href$="#cookie-settings"],[data-cookie-settings]');
    if (!target) return;
    event.preventDefault();
    open();
  });

  apply();
  if (option('banner') !== 'off' && !choice() && !isPrivate(location)) {
    // After the app has hydrated, so the framework does not remove the node.
    if (document.readyState === 'complete') open();
    else window.addEventListener('load', open);
  }
})();
