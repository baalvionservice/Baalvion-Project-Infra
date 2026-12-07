-- PayPal joins the rails a payment may be filed under.
ALTER TABLE pcl.payment_state DROP CONSTRAINT IF EXISTS pcl_payment_state_rail_chk;
ALTER TABLE pcl.payment_state ADD CONSTRAINT pcl_payment_state_rail_chk
  CHECK (rail IS NULL OR rail IN ('razorpay','payu','stripe','cashfree','paypal','bank_transfer','crypto'));
