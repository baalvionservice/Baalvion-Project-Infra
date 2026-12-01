-- Brings the three live internship listings (35, 401, 402) in line with the internship
-- programme: 3 to 6 months, hybrid, no guarantee of a job.
--
-- Do not use seedRoles.js for this on a live database: it rewrites every listing in the
-- catalogue and sets them back to draft unless --publish is passed.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f align-internship-listings.sql
--
-- Safe to run twice. Check the final SELECT: three rows, remote_allowed = false.
-- Listing 401 moves from 'Remote' to the Odisha office town, Koraput.

BEGIN;

UPDATE jobs.job_listings SET
    description = 'Three to six months, hybrid, on a product team shipping real features to real users, with a named mentor and weekly review. Strong performers may be offered a full-time role; this is not guaranteed.',
    city = 'Koraput',
    region = 'Odisha',
    location = 'Koraput, Odisha, India',
    place_slug = 'koraput',
    metro_slug = 'koraput',
    remote_allowed = false,
    updated_at = now()
WHERE id = 401 AND title = 'Software Engineering Intern';

UPDATE jobs.job_listings SET
    description = replace(description, 'Six months with the data team', 'Three to six months, hybrid, with the data team'),
    remote_allowed = false,
    updated_at = now()
WHERE id = 402 AND title = 'Data Science Intern';

UPDATE jobs.job_listings SET
    description = replace(description, 'Six months on the marketing team', 'Three to six months, hybrid, on the marketing team'),
    requirements = replace(requirements, 'Available for six months', 'Available for three to six months, at least three days a week on-site'),
    remote_allowed = false,
    updated_at = now()
WHERE id = 35 AND title = 'Marketing Design Intern';

SELECT id, title, city, remote_allowed, status, description, requirements
FROM jobs.job_listings
WHERE id IN (35, 401, 402)
ORDER BY id;

COMMIT;
