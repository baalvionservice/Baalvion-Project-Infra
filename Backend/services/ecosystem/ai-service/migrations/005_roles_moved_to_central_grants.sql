-- Staff roles moved to the central business grant (auth.business_grants, business 'ai'),
-- granted in admin.baalvion.com -> People and carried in the access token. This table is kept
-- as history of who held which role before the move; nothing reads it any more.
COMMENT ON TABLE ai.user_roles IS
    'Superseded 2026-11-29 by central business grants (business ai). Historical; not read.';
