-- Creator workspaces: content planner, team roles, approvals, comments. Run after 020.
BEGIN;
CREATE TABLE brand.media_research_workspaces (
    id SERIAL PRIMARY KEY,
    owner_id VARCHAR(64) NOT NULL,
    name VARCHAR(80) NOT NULL,
    personal BOOLEAN NOT NULL DEFAULT FALSE,
    require_approval BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_workspaces_owner ON brand.media_research_workspaces (owner_id);
CREATE TABLE brand.media_research_members (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    role VARCHAR(10) NOT NULL,
    display_name VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX media_research_members_once ON brand.media_research_members (workspace_id, user_id);
CREATE INDEX media_research_members_user ON brand.media_research_members (user_id);
CREATE TABLE brand.media_research_invites (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    code VARCHAR(40) NOT NULL UNIQUE,
    role VARCHAR(10) NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_by VARCHAR(64),
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_content (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    kind VARCHAR(10) NOT NULL DEFAULT 'video',
    status VARCHAR(12) NOT NULL DEFAULT 'idea',
    is_template BOOLEAN NOT NULL DEFAULT FALSE,
    connection_id INTEGER,
    notes VARCHAR(5000),
    script TEXT,
    description VARCHAR(5000),
    tags JSONB NOT NULL DEFAULT '[]',
    checklist JSONB NOT NULL DEFAULT '[]',
    targets JSONB NOT NULL DEFAULT '[]',
    due_on DATE,
    publish_on DATE,
    published_on DATE,
    published_url VARCHAR(500),
    assignee_id VARCHAR(64),
    approval VARCHAR(18) NOT NULL DEFAULT 'none',
    approval_by VARCHAR(64),
    approval_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_content_ws ON brand.media_research_content (workspace_id, status);
CREATE INDEX media_research_content_dates ON brand.media_research_content (workspace_id, publish_on, due_on);
CREATE TABLE brand.media_research_comments (
    id SERIAL PRIMARY KEY,
    content_id INTEGER NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    body VARCHAR(2000) NOT NULL,
    kind VARCHAR(10) NOT NULL DEFAULT 'comment',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_comments_item ON brand.media_research_comments (content_id, created_at);
COMMIT;
