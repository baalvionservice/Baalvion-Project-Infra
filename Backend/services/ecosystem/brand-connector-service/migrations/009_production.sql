-- Production: every piece of content from idea to published, with its tasks.
BEGIN;
CREATE TABLE brand.media_productions (
    id SERIAL PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'idea',
    priority VARCHAR(10) NOT NULL DEFAULT 'normal',
    platform VARCHAR(20),
    owner_staff_id INTEGER REFERENCES brand.staff_members (id),
    creator_id INTEGER,
    due_date DATE,
    publish_at TIMESTAMPTZ,
    published_url VARCHAR(500),
    notes VARCHAR(5000),
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_productions_status ON brand.media_productions (status);
CREATE INDEX media_productions_publish_at ON brand.media_productions (publish_at);
CREATE INDEX media_productions_due_date ON brand.media_productions (due_date);
CREATE TABLE brand.media_production_tasks (
    id SERIAL PRIMARY KEY,
    production_id INTEGER NOT NULL REFERENCES brand.media_productions (id),
    title VARCHAR(160) NOT NULL,
    assignee_staff_id INTEGER REFERENCES brand.staff_members (id),
    due_date DATE,
    done_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_production_tasks_production_id ON brand.media_production_tasks (production_id);
COMMIT;
