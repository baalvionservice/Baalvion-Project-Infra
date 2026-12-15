-- Developer API: keys a company's owner creates, and the replies kept for repeated requests.
BEGIN;

CREATE TABLE ctmarket.api_keys (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  name text NOT NULL,
  prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX api_keys_brand ON ctmarket.api_keys (brand_id);

-- A request sent twice with the same Idempotency-Key is carried out once.
CREATE TABLE ctmarket.api_idempotency (
  key_id bigint NOT NULL REFERENCES ctmarket.api_keys,
  idem_key text NOT NULL,
  request text NOT NULL,
  status int,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key_id, idem_key)
);
CREATE INDEX api_idempotency_age ON ctmarket.api_idempotency (created_at);

COMMIT;
