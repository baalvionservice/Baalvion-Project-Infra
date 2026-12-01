-- Choosing between models. Quality figures are only what an admin records with their source; none
-- are seeded, because we have run no benchmarks.
ALTER TABLE ai.models
    ADD COLUMN quality_score  integer CHECK (quality_score BETWEEN 0 AND 100),
    ADD COLUMN quality_source text;

CREATE TABLE ai.user_preferences (
    user_id            uuid PRIMARY KEY REFERENCES ai.users(id),
    selection_mode     text NOT NULL DEFAULT 'auto' CHECK (selection_mode IN ('auto', 'best_quality', 'lowest_cost')),
    max_credits        integer CHECK (max_credits > 0),
    excluded_providers text[] NOT NULL DEFAULT '{}',
    updated_at         timestamptz NOT NULL DEFAULT now()
);
