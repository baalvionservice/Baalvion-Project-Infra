-- Projects: a named group of one own channel (connected, or a tracked one), saved keywords, tracked competitors and a workspace. Run after 026.
BEGIN;
CREATE TABLE brand.media_research_projects (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    name VARCHAR(80) NOT NULL,
    connection_id INTEGER,
    channel_id INTEGER,
    workspace_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_projects_user ON brand.media_research_projects (user_id);
CREATE TABLE brand.media_research_project_items (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES brand.media_research_projects (id) ON DELETE CASCADE,
    kind VARCHAR(10) NOT NULL,
    ref_id INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (project_id, kind, ref_id)
);
COMMIT;
