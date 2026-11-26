# Stack settings after the November 2026 redeploy

Production moved to a new server. These files are copied from it.

Compose is run from the stack folder with the data and app files, plus the file for the service being changed:

| File | Services |
| --- | --- |
| `docker-compose.extra.yml` | proxy, jobs, about, IR, Law Elite, and mounted pm2 settings for platform and ecosystem |
| `docker-compose.forum.yml` | NodeBB forum and its database |
| `docker-compose.imperial.yml` | Imperialpedia (PHP) and its database |
| `docker-compose.baal.yml` | baal.baalvion.com static site (needs `baal-nginx.conf`) |
| `docker-compose.mining.yml` | mining.baalvion.com |

Insiders, community and gift card services need `--profile insiders --profile community --profile giftcard`.

Secrets live only in the server's `.env` files and are not in git.

Not covered here: Baalvion Media (see `deploy/baalvion-media/` on its branch), the Imperialpedia PHP source, and the database contents.
