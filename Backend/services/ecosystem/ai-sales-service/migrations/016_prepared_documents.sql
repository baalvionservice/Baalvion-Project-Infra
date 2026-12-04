-- Information a salesperson writes down during a visit, before the business has an account.
--
-- It is held with the sales records only until the business joins, then moved into its own
-- library. It arrives switched off, so the assistant says none of it until the business has read it.

CREATE TABLE customer_documents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id),
  title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  format      TEXT NOT NULL CHECK (format IN ('text','table')),
  content     TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 100000),
  revision    INTEGER NOT NULL DEFAULT 1,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_customer_documents ON customer_documents(customer_id, created_at);

-- Set on a document somebody else prepared, until the business switches it on.
ALTER TABLE knowledge_documents ADD COLUMN to_check BOOLEAN NOT NULL DEFAULT false;
