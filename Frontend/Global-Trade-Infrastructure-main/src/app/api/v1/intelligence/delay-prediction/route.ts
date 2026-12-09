import { NextResponse } from 'next/server';
import { predictiveDelayService } from '@/services/predictive-delay-service';
import { logger } from '@/services/observability-service';
import {
  principalFrom,
  rateLimit,
  clientKey,
  toErrorResponse,
  UnauthorizedError,
  RateLimitError,
} from '@/server/http/api';

/**
 * @file route.ts
 * @description API endpoint for triggering and retrieving shipment delay predictions.
 *
 * Every call runs a paid AI model, so it requires a gateway-verified identity and is
 * rate-limited per user. It was reachable anonymously before.
 */

/** Forecasts per user per minute. */
const FORECASTS_PER_MINUTE = 10;

export async function GET(req: Request) {
  try {
    const principal = principalFrom(req);
    rateLimit(clientKey(principal, 'ai:delay-prediction'), FORECASTS_PER_MINUTE, 60_000);
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof RateLimitError) return toErrorResponse(err);
    throw err;
  }

  const shipmentId = new URL(req.url).searchParams.get('shipmentId');
  if (!shipmentId) {
    return NextResponse.json(
      { success: false, error: { code: 'BAD_REQUEST', message: 'shipmentId is required' } },
      { status: 400 },
    );
  }

  try {
    const prediction = await predictiveDelayService.forecastShipmentDelay(shipmentId);
    return NextResponse.json({
      success: true,
      data: prediction,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('API_Intelligence', `PREDICTION_FAILURE: ${error instanceof Error ? error.message : String(error)}`);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Could not generate prediction' } },
      { status: 500 },
    );
  }
}
