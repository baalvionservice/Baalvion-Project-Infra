-- The central service's own payment id, needed to ask it for a refund.
ALTER TABLE billing_orders ADD COLUMN payment_id text;
ALTER TABLE billing_orders ADD COLUMN refunded_at timestamptz;
ALTER TABLE billing_orders ADD COLUMN refunded_by text;
ALTER TABLE billing_orders DROP CONSTRAINT billing_orders_status_check;
ALTER TABLE billing_orders ADD CONSTRAINT billing_orders_status_check
    CHECK (status IN ('created', 'paid', 'failed', 'refunding', 'refunded'));
