'use client';

import { createGatewaySession } from '@baalvion/auth-sdk';

// Same-origin path: the session lives in HttpOnly cookies, so no token is readable here.
export const BFF = '/auth-bff';
export const session = createGatewaySession({ gatewayUrl: BFF });
