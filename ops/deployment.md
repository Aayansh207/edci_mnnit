# Lightsail release runbook

Feature branches open PRs to dev. Require the Portal verify job before merging. A push to dev can deploy staging. Promote a tested revision through a reviewed dev-to-main PR. Production requires a manual run on main, the full approved commit SHA and protected environment approval. Keep both deployment flags disabled until setup is complete.

## Provision each environment separately

1. Create an x86-64 Linux Lightsail instance with Docker Engine, Bash and Caddy. Attach a [static IPv4 address](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-create-dns-entry.html). In the authoritative DNS zone at BigRock, point staging and the production hostname at their respective addresses using A records. Preserve mail and Clerk verification records.
2. Allow inbound HTTP and HTTPS. Restrict SSH to trusted admin and runner egress. Use a runner with fixed egress or a private route if required. Never expose 3000 or 5432. Install ops/Caddyfile as /etc/caddy/Caddyfile, replace the domain placeholder with the actual hostname, validate with `caddy validate --config /etc/caddy/Caddyfile` and reload Caddy. Check the certificate and HTTP redirect.
3. Use separate private [managed PostgreSQL databases](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-connecting-to-your-postgres-database.html) in the same region as each instance. Require verified TLS and install the provider CA for both clients if needed. Use distinct runtime and schema migration roles. Use synthetic staging data.
4. Create a dedicated deploy user with Docker access (root-equivalent). Use separate Ed25519 keys. Place Docker env files outside the checkout, owned by that user with mode 600, one unquoted KEY=value per line. /etc/edci/runtime.env needs DATABASE_URL, CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY. /etc/edci/migrate.env needs only the migration DATABASE_URL for that same database. Do not use the local Compose stack on the host.
5. Create GitHub environments staging (dev only) and production (main only). Require independent reviewers for production, disable self-approval and bypass. Set environment variables SSH_TARGET (user@host), APP_URL (HTTPS origin), NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (same as host), and secrets SSH_KEY and KNOWN_HOSTS (verify the host key fingerprint via the Lightsail console). Enable repository variable STAGING_ENABLED=true after setup. Enable PRODUCTION_ENABLED=true only after acceptance. Manual dispatch becomes available once the workflow is on main.

## Release and verification

- Review SQL with the owner. Require backward-compatible additions first. Delay drops until the rollback window closes. Confirm a restorable backup and maintenance plan before destructive work. Resolve the current Next.js dependency warning with the application owner before public exposure.
- CI uses dummy keys and disposable Postgres. Release builds use only the destination publishable key. Images transfer over SSH. The host runs prisma migrate deploy before stopping the old web container. Allow a short restart interruption. Failed readiness restores the previous container if available.
- Monitor Actions and `docker logs --since 10m edci-web`. Probe /api/health externally every minute and alert on repeated failures. Expect 200 and database connected. A 503 means the database probe failed. Never log credentials, resume URLs or student data.
- Confirm Caddy HTTPS, real Clerk signup, sign-in, dashboard redirect and sign-out on the correct origin. Check anonymous /api/auth/me returns 401. With Prabhat verify private bucket access, anonymous denial, cross-user denial and signed URL expiry. With Pravesh and Shivam test recruitment and notification workflows when shipped. Record commit, environment, migration status and smoke results for all four owners. Stop promotion on failure.

## Recovery

If migration fails, inspect _prisma_migrations with the owner. Repair forward and rerun only after review. Never reset a shared database. If public checks fail after activation, inspect Caddy and app logs. Verify the previous image is schema-compatible and edci-previous exists before running:

```sh
docker inspect edci-previous && docker stop edci-web && docker rename edci-web edci-failed &&
  docker rename edci-previous edci-web && docker update --restart=unless-stopped edci-web && docker start edci-web
```

Use a unique failed-container name on repeated attempts. Recheck HTTPS and smoke tests. Revert the faulty change by PR and redeploy. Keep prior images and monitor disk usage.

Enable automated database backups, take a snapshot before releases and store encrypted off-host logical dumps. Agree retention and recovery targets with the team. Rehearse restoration into a separate private instance monthly. In a data incident freeze writes, restore to a clean target, validate migrations, record counts and file references, update both database URLs and redeploy. Keep the original for investigation. Notify the team of impact, timeline and recovery without personal data.
