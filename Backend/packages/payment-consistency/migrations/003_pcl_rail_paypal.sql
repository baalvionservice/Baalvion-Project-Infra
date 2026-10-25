-- Allow 'paypal' as a payment rail. The CHECK from 002 listed the rails known at the time, so
-- the first PayPal capture would have been rejected by the database. Kept in lock-step with
-- PAYMENT_RAILS in @baalvion/sites.
ALTER TABLE pcl.payment_state DROP CONSTRAINT IF EXISTS pcl_payment_state_rail_chk;
ALTER TABLE pcl.payment_state ADD CONSTRAINT pcl_payment_state_rail_chk
  CHECK (rail IS NULL OR rail IN ('razorpay','payu','stripe','cashfree','paypal','bank_transfer','crypto'));
