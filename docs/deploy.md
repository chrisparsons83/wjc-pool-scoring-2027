# Deploying to wjc.fantasyoth.com

A push to `main` runs `.github/workflows/deploy.yml`: it typechecks and tests, builds the image,
pushes it to `sjc.vultrcr.com/chrisparsons/wjc-pool-scoring`, then on the Vultr box copies
`docker-compose.production.yml` to `~/wjc-pool-scoring`, writes `.env` there and restarts the
services. The box's shared Traefik routes to `site` over the external `web` network. `poller` isn't
routed to. Both keep the SQLite file in `~/wjc-pool-scoring/data`.

## Certificate

TLS uses a **Cloudflare Origin CA** certificate, not Let's Encrypt.

- The cert and key sit on the server next to Traefik's files. Traefik serves them from a
  `tls.certificates` entry in its dynamic config, and picks them by SNI. The router therefore has
  `tls=true` and no `certresolver`.
- They're never in this repo or in GitHub secrets, and CI never writes to the Traefik config.
- They **expire around 2041**. Cloudflare sends no expiry notice.
- The `wjc` DNS record must stay **Proxied**, with SSL/TLS set to **Full (strict)**. Browsers don't
  trust an Origin CA certificate, so a DNS-only record shows every visitor a certificate error.

## Manual steps

Once, before the first deploy.

- [ ] **1. Create the certificate.** In Cloudflare, SSL/TLS → Origin Server → Create Certificate,
  for `wjc.fantasyoth.com`, valid for 15 years, in PEM format. The key is only shown once.

- [ ] **2. Give it to Traefik.** Copy the cert and key to the server, next to Traefik's files, and
  make the key readable only by its owner. Add this to Traefik's dynamic config, with the paths as
  Traefik's container sees them. If the file already has a `tls.certificates` list, add to it.

  ```yaml
  tls:
    certificates:
      - certFile: /path/to/wjc.fantasyoth.com.pem
        keyFile: /path/to/wjc.fantasyoth.com.key
  ```

- [ ] **3. Create the DNS record.** An `A` record for `wjc` pointing at the box, **Proxied** from the
  start, with the zone on **Full (strict)**. The zone setting covers every proxied host on
  `fantasyoth.com`, so if it isn't on Full (strict) already, check the others have valid
  certificates before changing it.

- [ ] **4. Add the CI secrets** under Settings → Secrets and variables → Actions.

  | Secret | Value |
  |---|---|
  | `REGISTRY_USERNAME` | Vultr registry login |
  | `REGISTRY_PASSWORD` | Vultr registry password |
  | `DEPLOY_HOST` | the server's address |
  | `DEPLOY_PORT` | SSH port |
  | `DEPLOY_USER` | SSH user, who must be able to run `docker` |
  | `DEPLOY_KEY` | SSH private key for that user |

  The app itself has no secrets. The hostname defaults to `wjc.fantasyoth.com`; an `APP_HOST`
  Actions variable overrides it.

- [ ] **5. Let Cloudflare cache the pages.** It doesn't cache HTML by default, so without this every
  view reaches the box. Under Caching → Cache Rules, create a rule:

  - When: hostname equals `wjc.fantasyoth.com` **and** URI path does not start with `/assets/`
    (scripts and styles are cached by default already).
  - Cache eligibility: **Eligible for cache**.
  - Edge TTL: **Use cache-control header if present, bypass cache if not**, which leaves errors
    uncached.
  - Browser TTL: **Respect origin TTL**.

If `main` was pushed before step 4, run the Deploy workflow by hand from the Actions tab.

## On the server

Run these in `~/wjc-pool-scoring`.

```sh
docker compose -f docker-compose.production.yml logs -f poller

# Re-read the sheets after the first Game has started, when the poller no longer does.
docker compose -f docker-compose.production.yml exec poller npm run sync-sheets
```

A deploy restarts both services. The poller does whatever is due as soon as it starts.

To roll back, set the image tag in `docker-compose.production.yml` on the server to an earlier
commit's full SHA and run `docker compose -f docker-compose.production.yml up -d`. The next deploy
puts `latest` back.

## Running the image locally

```sh
docker compose up --build   # http://localhost:3000
```

The containers run as user 1000. If yours differs, start them with
`APP_UID=$(id -u) APP_GID=$(id -g) docker compose up --build`.
