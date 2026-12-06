-- What a business has written down for its assistant: timings, prices, services, directions.

CREATE TABLE knowledge_documents (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL REFERENCES workspaces(id),
  title      TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  format     TEXT NOT NULL CHECK (format IN ('text','table')),
  content    TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 100000),
  in_use     BOOLEAN NOT NULL DEFAULT true,
  revision   INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at TIMESTAMPTZ,
  UNIQUE (tenant_id, id)
);
CREATE INDEX idx_knowledge_documents ON knowledge_documents(tenant_id, created_at) WHERE removed_at IS NULL;

-- Passages small enough to hand to an assistant in the middle of a call.
CREATE TABLE knowledge_passages (
  tenant_id   UUID NOT NULL,
  document_id UUID NOT NULL,
  position    INTEGER NOT NULL,
  heading     TEXT NOT NULL,
  body        TEXT NOT NULL,
  -- 'english' matches word forms; 'simple' keeps Hindi, Marathi and names exactly as written.
  search      TSVECTOR GENERATED ALWAYS AS (
                setweight(to_tsvector('english', heading), 'A') || setweight(to_tsvector('english', body), 'B')
                || to_tsvector('simple', heading || ' ' || body)
              ) STORED,
  PRIMARY KEY (tenant_id, document_id, position),
  FOREIGN KEY (tenant_id, document_id) REFERENCES knowledge_documents(tenant_id, id)
);
CREATE INDEX idx_knowledge_search ON knowledge_passages USING gin(search);

ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_documents
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE knowledge_passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_passages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_passages
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
