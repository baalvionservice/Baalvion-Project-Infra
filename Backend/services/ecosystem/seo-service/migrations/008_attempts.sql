-- Every free check a visitor sets off, counted before it runs. Counting finished checks let
-- failing or simultaneous ones through, and gave repeated enquiries away free.
CREATE TABLE public_attempts (
    visitor     text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX public_attempts_visitor ON public_attempts (visitor, created_at);
CREATE INDEX public_attempts_time ON public_attempts (created_at);
