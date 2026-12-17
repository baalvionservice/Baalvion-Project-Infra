# Starting the proxy gateway on a single host

The gateway sells bandwidth bought from an upstream supplier. Do these in order.

## 1. Before you start

- A supplier account with a proxy address, username and password.
- A DNS **A record** for the proxy hostname pointing straight at the host. It must not go through
  an HTTP CDN proxy, which cannot carry these ports.
- TCP ports 10000 and 1080 reachable from the internet.
- Plan prices checked against the supplier's price per GB. A subscription's included bandwidth
  (`organizations.bandwidth_limit_gb`) is honoured in full.

## 2. Turn on charging (proxy-service)

1. `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f Backend/services/infrastructure/proxy-service/sql/005_prepaid_metering.sql`
2. Set `PREPAID_METER_ENABLED=true` on proxy-service and restart it. Run exactly one instance.
   `PAYG_INR_PER_GB` sets the price per GB.
3. The Redis key `meter:heartbeat` should now exist.

## 3. Start the gateway

Create `gateway.env` next to the compose file, readable only by the deploy user:

```
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DBNAME?sslmode=disable
REDIS_URL=redis://:PASSWORD@HOST:6379
PROVIDERS_JSON=[{"name":"supplier","kind":"http","address":"HOST:PORT","usernameTemplate":"USERNAME","password":"PASSWORD","countries":["*"],"costPerGb":1}]
```

The database user must be able to look up proxy keys across all tenants (it runs before any tenant
is known), the same access proxy-service has today.

Supplier-specific targeting syntax goes in `usernameTemplate`; see `providers.example.json`.

For DataImpulse use `"address":"gw.dataimpulse.com:823"` and `"usernameTemplate":"LOGIN{dataimpulse}"`.
Only country and sticky session are forwarded; state, city, ZIP and ASN targeting are dropped
because the supplier bills them at double rate.
Then run `docker compose -f docker-compose.gateway.yml up -d --build`.

## 4. Check

- A key with no balance gets `402`.
- Top up a little, then `curl -x "http://customer-x:<proxy key>@HOST:10000" https://api.ipify.org`
  prints a supplier IP, and the wallet balance drops.

## How cutoff works

Traffic is carried only while `meter:heartbeat` exists **and** the organization has wallet balance
or unused subscription bandwidth. Open connections report usage about once a second and are closed
when the money runs out. A customer can overrun by a few seconds of traffic at their speed cap; the
wallet goes negative by that amount and the next top-up covers it.

To stop selling at once: `docker compose -f docker-compose.gateway.yml down`.
