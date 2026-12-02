# Giftcard service down in production (found 2026-12-02)

## Symptom
`https://community.marketunderworld.com/api/giftcard-proxy/health` returns **502**.
Container `baalvion-giftcard-service:local` (compose service `app-giftcard`, profile
`giftcard`) has been `Exited (1)` for 7 days.

## Cause
The container crashes on boot in `service/codeVault.js`:
`GIFTCARD_CODE_ENCRYPTION_KEY (32 bytes) is required in production`.
The variable is not set in `/opt/baalvion/stack/.env` (the file `app-giftcard` reads).

## Is it safe to create a new key?
Yes, checked on 2026-12-02: `giftcard.gift_card_orders` has **0 rows, 0 stored codes**,
so a new key cannot orphan any encrypted data.
**Once real orders exist, never replace this key.** Rotate it with
`GIFTCARD_CODE_ENCRYPTION_KEY_PREVIOUS` (see `codeVault.js`).

## Fix (run on your machine; the key is generated on the server and never printed)
Windows `cmd`/PowerShell (double quotes outside; single quotes break there):
```
ssh baalvion-prod "cd /opt/baalvion/stack && cp -p .env .env.bak-before-giftcard-key && echo >> .env && echo GIFTCARD_CODE_ENCRYPTION_KEY=$(openssl rand -hex 32) >> .env && docker compose -f docker-compose.data.yml -f docker-compose.app.yml -f docker-compose.extra.yml --profile giftcard up -d --no-deps app-giftcard"
```

## Verify
```bash
ssh baalvion-prod "docker ps --filter name=giftcard --format '{{.Names}} {{.Status}}'"   # Up ... (healthy)
curl -s -o /dev/null -w '%{http_code}\n' https://community.marketunderworld.com/api/giftcard-proxy/health   # no longer 502
```
If it crashes again, read `docker logs --tail 25 <container>`. The next likely missing
values are the `RELOADLY_CLIENT_ID`, `RELOADLY_CLIENT_SECRET` and `RELOADLY_ENV` variables
the compose file expects in `.env`.

## Roll back
`cp -p .env.bak-before-giftcard-key .env` and stop the container.

## Also back up the key
Copy the new key (`grep GIFTCARD_CODE_ENCRYPTION_KEY /opt/baalvion/stack/.env`) into your
password manager. A lost key makes every stored gift-card code unreadable.
