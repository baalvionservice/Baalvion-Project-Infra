import { NextRequest, NextResponse } from 'next/server';
import { createProxy, proxyMethod } from '@/lib/api/proxy-handler';
import { getSellerTypesOnServer } from '@/lib/api/seller-types';

// Same-origin bridge to commerce-service (stores, categories, products, product media). Mirrors
// community-proxy/route.ts's cookie-to-Bearer translation, plus PATCH and a multipart pass-through
// for product-media upload — see lib/api/proxy-handler.ts for why those two extras exist here.
const COMMERCE_API_BASE = process.env.COMMERCE_UPSTREAM_URL ?? '';
const proxy = createProxy(COMMERCE_API_BASE, { edgeKey: true });

// Product sellers are switched on and off in /admin/seller-types. The shop service is not changed for this, so the
// switch is checked here: a new application is refused while the type is closed. Staff reviewing applications and
// sellers already approved are not affected (they never POST a new application).
async function guarded(request: NextRequest, path: string[]): Promise<NextResponse> {
  if (request.method === 'POST' && path.join('/').replace(/\/+$/, '') === 'seller-applications') {
    const status = (await getSellerTypesOnServer()).products;
    if (!status.open) {
      return NextResponse.json(
        { success: false, error: { code: 'SELLER_TYPE_CLOSED', message: status.note || 'Product sellers are not taking new applications right now.' } },
        { status: 403 },
      );
    }
  }
  return proxy(request, path);
}

export const GET = proxyMethod(proxy);
export const POST = proxyMethod(guarded);
export const PATCH = proxyMethod(proxy);
export const PUT = proxyMethod(proxy);
export const DELETE = proxyMethod(proxy);
