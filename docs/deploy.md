# Deploying to wjc.fantasyoth.com

A push to `main` runs `.github/workflows/deploy.yml`: it typechecks and tests, builds the image,
pushes it to `sjc.vultrcr.com/chrisparsons/wjc-pool-scoring`, then on the Vultr box copies
`docker-compose.production.yml` to `~/wjc-pool-scoring`, writes `.env` there and restarts the
services. The run fails if either service doesn't stay up. The box's shared Traefik routes to `site`
over the external `web` network. `poller` isn't routed to. Both keep the SQLite file in `~/wjc-pool-scoring/data`.

## Certificate

TLS uses a **Cloudflare Origin CA** certificate, not Let's Encrypt.

- The cert and key sit on the server next to Traefik's files, in `~/traefik/certs`. Traefik serves
  them from a `tls.certificates` entry in `traefik_dynamic.toml`, and picks them by SNI. The router
  therefore has `tls=true` and no `certresolver`.
- They're never in this repo or in GitHub secrets, and CI never writes to the Traefik config.
- They **expire on 19 December 2041**. Cloudflare sends no expiry notice.
- The `wjc` DNS record must stay **Proxied**, with SSL/TLS set to **Full (strict)**. Browsers don't
  trust an Origin CA certificate, so a DNS-only record shows every visitor a certificate error.

## Manual steps

Once, before the first deploy.

- [x] **1. Create the certificate.** In Cloudflare, SSL/TLS → Origin Server → Create Certificate,
  for `wjc.fantasyoth.com`, valid for 15 years, in PEM format. The key is only shown once.

- [x] **2. Give it to Traefik.** Put the cert and key in `~/traefik/certs`, readable only by their
  owner. Traefik sees only what's mounted into it, so mount that directory in
  `~/traefik/docker-compose.yaml`:

  ```yaml
  - "./certs:/certs:ro"
  ```

  Add the cert to `~/traefik/traefik_dynamic.toml`:

  ```toml
  [[tls.certificates]]
    certFile = "/certs/wjc.fantasyoth.com.pem"
    keyFile = "/certs/wjc.fantasyoth.com.key"
  ```

  Then run `docker compose up -d` in `~/traefik`. This recreates Traefik, so every site on the box
  is down for a few seconds.

- [x] **3. Create the DNS record.** An `A` record for `wjc` pointing at the box, **Proxied** from the
  start, with the zone on **Full (strict)**. The zone setting covers every proxied host on
  `fantasyoth.com`, so if it isn't on Full (strict) already, check the others have valid
  certificates before changing it. If the site redirects to itself, SSL/TLS is still on Flexible.

- [x] **4. Add the CI secrets** under Settings → Secrets and variables → Actions.

  | Secret | Value |
  |---|---|
  | `REGISTRY_USERNAME` | Vultr registry login |
  | `REGISTRY_PASSWORD` | Vultr registry password |
  | `DEPLOY_HOST` | the server's address |
  | `DEPLOY_PORT` | SSH port |
  | `DEPLOY_USER` | SSH user, who must be able to run `docker` |
  | `DEPLOY_KEY` | SSH private key for that user |
  | `DEPLOY_FINGERPRINT` | optional, not part of the tick above: the server's host key fingerprint |

  Until `DEPLOY_FINGERPRINT` is set, the deploy doesn't check which server it's talking to. Get it on
  the server with `ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub | cut -d ' ' -f2`. If the
  deploy then fails on the host key, the server offered another type: use `ssh_host_ecdsa_key.pub`.

  The app itself has no secrets. The hostname defaults to `wjc.fantasyoth.com`; an `APP_HOST`
  Actions variable overrides it. If you set one, change `SITE_ORIGIN` in `src/routes/__root.tsx` too:
  the link previews' image has its full address in it.

- [x] **5. Let Cloudflare cache the pages.** It doesn't cache HTML by default, so without this every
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

To roll back, set `IMAGE_TAG` in `.env` on the server to an earlier commit's full SHA and run
`docker compose -f docker-compose.production.yml up -d`. The next deploy sets it to its own commit.

## Running the image locally

```sh
docker compose up   # builds first, then http://localhost:3000
```

The containers run as user 1000. If yours differs, start them with
`APP_UID=$(id -u) APP_GID=$(id -g) docker compose up`.
