-- When the salesperson means to go back. Empty when nothing is planned.
ALTER TABLE customers ADD COLUMN next_visit_at TIMESTAMPTZ;
CREATE INDEX idx_customers_next_visit ON customers(salesperson_id, next_visit_at) WHERE next_visit_at IS NOT NULL;
