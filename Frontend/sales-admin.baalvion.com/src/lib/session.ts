'use client';

import { createGatewaySession } from '@baalvion/auth-sdk';

/** For the few addresses Next does not prefix by itself. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// Same-origin path: the session lives in HttpOnly cookies, so no token is readable here.
export const BFF = `${BASE_PATH}/auth-bff`;
export const session = createGatewaySession({ gatewayUrl: BFF });
