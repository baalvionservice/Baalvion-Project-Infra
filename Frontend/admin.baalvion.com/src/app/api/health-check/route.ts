import { NextResponse } from 'next/server';

interface ServiceDef {
  name: string;
  url: string;
  port: number;
}

// [name, env key, default port]. Override a URL with <KEY>_SERVICE_URL (e.g. COMMUNITY_SERVICE_URL).
// Ports are each service's own PORT default. quality-inspection-service is left out: it defaults
// to 3050, which collides with insiders-service, so give it its own port before adding it here.
const REGISTRY: Array<[string, string, number]> = [
  // identity
  ['Auth Service', 'AUTH', 3001], ['Auth Gateway', 'AUTH_GATEWAY', 3099], ['Session Service', 'SESSION', 3022],
  ['OAuth Service', 'OAUTH', 3023], ['RBAC Service', 'RBAC', 3055],
  // platform
  ['Admin Service', 'ADMIN', 3021], ['Dashboard Service', 'DASHBOARD', 3009], ['Tenant Service', 'TENANT', 3043],
  // commerce
  ['Commerce Service', 'COMMERCE', 3012], ['Order Service', 'ORDER', 3013], ['Market Service', 'MARKET', 3007],
  ['Trade Service', 'TRADE', 3025], ['Marketplace Service', 'MARKETPLACE', 3060],
  // ecosystem
  ['About Service', 'ABOUT', 3010], ['Agent Service', 'AGENT', 3044], ['AI Service', 'AI', 3112],
  ['Brand Connector Service', 'BRAND_CONNECTOR', 3006], ['CanWeMarry Service', 'CANWEMARRY', 3070],
  ['Community Service', 'COMMUNITY', 3064], ['CTM Service', 'CTM', 3017], ['Giftcard Service', 'GIFTCARD', 3065],
  ['Insiders Service', 'INSIDERS', 3050], ['IR Service', 'IR', 3008], ['Jobs Service', 'JOBS', 3002],
  ['Mining Service', 'MINING', 3003], ['Real Estate Service', 'REAL_ESTATE', 3005],
  // infrastructure
  ['Notification Service', 'NOTIF', 3031], ['Audit Service', 'AUDIT', 3032], ['Developer Service', 'DEVELOPER', 3042],
  ['Realtime Service', 'REALTIME', 3040], ['Report Service', 'REPORT', 3041], ['Search Service', 'SEARCH', 3036],
  ['Proxy Service', 'PROXY', 4000],
  // knowledge
  ['CMS Service', 'CMS', 3018], ['Imperialpedia Service', 'IMPERIALPEDIA', 3004], ['Law Service', 'LAW', 3015],
  ['News Service', 'NEWS', 3045],
  // trade
  ['Network Graph Service', 'NETWORK_GRAPH', 3047], ['Order Execution Service', 'ORDER_EXECUTION', 3052],
  ['Product Registry Service', 'PRODUCT_REGISTRY', 3048], ['Supplier Lifecycle Service', 'SUPPLIER_LIFECYCLE', 3051],
  ['Trade Documentation Service', 'TRADE_DOCUMENTATION', 3049],
];

const SERVICES: ServiceDef[] = REGISTRY.map(([name, key, port]) => ({
  name,
  url: process.env[`${key}_SERVICE_URL`] || `http://localhost:${port}`,
  port,
}));

async function checkService(svc: ServiceDef) {
  const start = Date.now();
  try {
    const res = await fetch(`${svc.url}/health`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    const latencyMs = Date.now() - start;
    return {
      name:      svc.name,
      url:       svc.url,
      port:      svc.port,
      status:    res.ok ? 'up' : 'down',
      latencyMs,
      checkedAt: new Date().toISOString(),
    } as const;
  } catch {
    return {
      name:      svc.name,
      url:       svc.url,
      port:      svc.port,
      status:    'down' as const,
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function GET() {
  const results = await Promise.all(SERVICES.map(checkService));
  return NextResponse.json(results, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
