import Script from 'next/script';

// The central Baalvion support desk. It decides by this site's address whether to appear, and
// staff answer from admin.baalvion.com.
export function SupportWidget() {
  const src = process.env.NEXT_PUBLIC_SUPPORT_WIDGET_URL;
  return src ? <Script src={src} strategy="lazyOnload" /> : null;
}
