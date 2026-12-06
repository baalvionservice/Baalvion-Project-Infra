/** Where customers and salespeople sign in. Read per request, so it is a deploy-time setting. */
export const salesSite = () => (process.env.SALES_SITE_URL ?? 'http://localhost:3121').replace(/\/+$/, '');
