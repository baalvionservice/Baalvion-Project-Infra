# Server tools for the Baalvion Insiders directory

These run on the production server (`/opt/baalvion/stack/tools/`). They are kept here so a rebuilt
server can be restored. They hold no secrets: the Companies House key is read at run time from
`/opt/baalvion/stack/secrets/companies-house.key` (root-only) and passed to the import container
as `COMPANIES_HOUSE_KEY`; it is never written to a file in the repo or to a log.

| Script | What it does |
|---|---|
| `insiders-ingest.sh <name> <script.js> [args]` | Runs one script from `Backend/services/ecosystem/insiders-service/scripts/` in a throwaway container started from the live insiders image (3 GB memory, curl added, SEC downloads cached in `/opt/baalvion/ingest-cache/formd`). If `/opt/baalvion/ingest-cache/overlay/` exists, its `.js` files are mounted over `/app` so a fix can run before the image is rebuilt; it is empty or absent when the image is current. Always `--dry` first and take a backup. |
| `insiders-daily.sh` | The daily refresh. Cron: `30 6 * * *` (12:00 India time). Steps: SEC Form D funds and companies from EDGAR's daily index (last `RECENT` days, default 4), UK companies from 10 days back, the shared-address cleanup, then the retention purge for files founders attach to requests. A `flock` lock skips overlapping runs. Log: `/var/log/baalvion-insiders-daily.log`. |
| `insiders-catchup.sh` | One-off catch-up after a gap: runs `insiders-daily.sh` over the last `RECENT` days (default 70). |

## Restoring on a new server
1. Copy this folder to `/opt/baalvion/stack/tools/` and `chmod 700` the scripts.
2. Put the Companies House key in `/opt/baalvion/stack/secrets/companies-house.key` (mode 600). The owner keeps the original in the credentials folder.
3. Add the cron line: `30 6 * * * /opt/baalvion/stack/tools/insiders-daily.sh >> /var/log/baalvion-insiders-daily.log 2>&1`
4. Create `/opt/baalvion/data/insiders-help-files` owned by uid 100 (the compose file mounts it for private founder files).
