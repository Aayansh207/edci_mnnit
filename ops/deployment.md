# Lightsail release runbook

Feature branches open PRs to dev. Require the Portal verify job before merging. A push to dev can deploy staging. Promote a tested revision through a reviewed dev-to-main PR. Production requires a manual run on main, the full approved commit SHA and protected environment approval. Keep both deployment flags disabled until setup is complete.

## Provision each environment separately

1. Create an x86-64 Linux Lightsail instance with Docker Engine, Bash and Caddy. Attach a [static IPv4 address](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-create-dns-entry.html). In the authoritative DNS zone at BigRock, point staging and the production hostname at their respective addresses using A records. Preserve mail and Clerk verification records.
2. Allow inbound HTTP and HTTPS. Restrict SSH to trusted admin and runner egress. Use a runner with fixed egress or a private route if required. Never expose 3000 or 5432. Install ops/Caddyfile as /etc/caddy/Caddyfile, replace the domain placeholder with the actual hostname, validate with `caddy validate --config /etc/caddy/Caddyfile` and reload Caddy. Check the certificate and HTTP redirect.
3. Use separate private [managed PostgreSQL databases](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-connecting-to-your-postgres-database.html) in the same region as each instance. Require verified TLS and install the provider CA for both clients if needed. Use distinct runtime and schema migration roles. Use synthetic staging data.
4. Create a dedicated deploy user with Docker access (root-equivalent). Use separate Ed25519 keys. Place Docker env files outside the checkout, owned by that user with mode 600, one unquoted KEY=value per line. /etc/edci/runtime.env needs DATABASE_URL, CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and the storage settings below. /etc/edci/migrate.env needs only the migration DATABASE_URL for that same database. Do not use the local Compose stack on the host.
5. Create GitHub environments staging (dev only) and production (main only). Require independent reviewers for production, disable self-approval and bypass. Set environment variables SSH_TARGET (user@host), APP_URL (HTTPS origin), NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (same as host), and secrets SSH_KEY and KNOWN_HOSTS (verify the host key fingerprint via the Lightsail console). Enable repository variable STAGING_ENABLED=true after setup. Enable PRODUCTION_ENABLED=true only after acceptance. Manual dispatch becomes available once the workflow is on main.

## Private storage and migration preflight

Use a separate Cloudinary product environment for staging and production. In `/etc/edci/runtime.env` set `STORAGE_DRIVER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `STORAGE_SIGNED_URL_SECRET`. Generate the last value separately with `openssl rand -hex 32`. Do not expose these variables in the client, migration container, Docker build arguments or repository.

The gateway uses Cloudinary's [authenticated raw asset API](https://cloudinary.com/documentation/image_upload_api_reference). Public IDs retain their file extensions and must match the database storage key exactly. Configure the service account for uploading, downloading and destroying authenticated raw assets. Check the product environment allows PDF delivery. Disable anonymous access to these assets. The browser receives a five-minute application link. After checking the session and permissions the server redeems a separate 60-second Cloudinary download URL. Never log either signed URL. Keep the application signing key stable across replicas and rotate it independently of Cloudinary and Clerk.

Activation checks all three images and performs a synthetic storage round trip before migration and before stopping the running container. Missing permissions, failure to refuse an overwrite or a failed probe stop activation. Ensure the runtime and migration URLs reach the same database. The additive storage_tasks migration holds pending metadata and retryable cleanup records. It does not verify historic objects. Reconcile older files against backups and application references before opening access.

## Release and verification

- Review SQL with the owner. Require backward-compatible additions first. Delay drops until the rollback window closes. Confirm a restorable backup and maintenance plan before destructive work. Resolve the current Next.js dependency warning with the application owner before public exposure.
- CI uses dummy keys and disposable Postgres. Release builds use only the destination publishable key. Images transfer over SSH. The host runs prisma migrate deploy before stopping the old web container. Allow a short restart interruption. Failed readiness restores the previous container if available.
- Monitor Actions and `docker logs --since 10m edci-web`. Probe /api/health externally every minute and alert on repeated failures. Expect 200 and database connected. A 503 means the database probe failed. Never log credentials, resume URLs or student data.
- Confirm Caddy HTTPS, real Clerk signup, sign-in, dashboard redirect and sign-out on the correct origin. Check anonymous /api/auth/me returns 401. With Prabhat verify private Cloudinary access, anonymous denial, cross-user denial and signed URL expiry. With Pravesh and Shivam test recruitment and notification workflows when shipped. Record commit, environment, migration status and smoke results for all four owners. Stop promotion on failure.

## Recovery

If migration fails, inspect _prisma_migrations with the owner. Repair forward and rerun only after review. Never reset a shared database. If public checks fail after activation, inspect Caddy and app logs. Verify the previous image is schema-compatible and edci-previous exists before running:

```sh
docker inspect edci-previous && docker stop edci-web && docker rename edci-web edci-failed &&
  docker rename edci-previous edci-web && docker update --restart=unless-stopped edci-web && docker start edci-web
```

Use a unique failed-container name on repeated attempts. Recheck HTTPS and smoke tests. Revert the faulty change by PR and redeploy. Keep prior images and monitor disk usage.

Enable automated database backups, take a snapshot before releases and store encrypted off-host logical dumps. Agree retention and recovery targets with the team. Rehearse restoration into a separate private instance monthly. In a data incident freeze writes, restore to a clean target, validate migrations, record counts and file references, update both database URLs and redeploy. Keep the original for investigation. Notify the team of impact, timeline and recovery without personal data.


## Staging sign-off

Use a synthetic Clerk account per role. With `STAGING_ORIGIN` set to the exact HTTPS origin without a trailing slash, supply a short-lived `STAGING_SESSION` via the secret environment and `STAGING_ROLE` as STUDENT, HR, ADMIN or SUPER_ADMIN. Run `node scripts/staging-check.mjs` once per role and unset the session immediately. The script checks anonymous behavior, active identity and one role-specific GET. It does not change data. Do not save tokens in shell history or logs.

In the browser verify signup, callback, sign-out, disabled accounts, first-time onboarding, actual PDF transfer, cross-user denial, expired link refusal, application attachment, reviewer download and deletion of an unused version. Compare the downloaded bytes, interview state, notifications and audit history. Record release SHA, migration names, backup time, role results and unresolved failures. A failing public check after activation requires operator review of schema compatibility before the recovery procedure above.

## Scheduled operations

Install the reviewed host scripts outside the application checkout. Use an external monitor with Node and curl to run `APP_URL=https://your-host.example bash ops/monitor.sh` every minute. It retries three times and exits nonzero on failure. Route nonzero exits to the approved on-call service and rehearse a staging outage. No alert recipient is built in.

The following are suggested starting intervals. Configure timers with failure alerts and prevent overlapping runs. The host helper selects the operations image using the active release label.

| Command | Frequency | Response |
|---|---|---|
| `bash ops/maintain.sh metrics` | Every 5 minutes | Check DB latency, connections and overdue storage work. A task older than 30 minutes past due or three failed attempts produces a nonzero exit. |
| `bash ops/maintain.sh cleanup` | Every 5 minutes | Processes at most 100 tasks, gives expired uploads 10 minutes of grace, skips referenced keys and retries failed deletes after 10 minutes. Investigate repeated failures before manually removing anything. |
| `bash ops/maintain.sh check` | Hourly and after storage changes | Verifies a unique synthetic object without writing applicant data. |

The in-process request limiter uses the Clerk identity per app instance, so campus users do not share an IP quota. Defaults per minute are 10 bulk requests, 30 résumé or file requests and 60 other protected API writes. Rejections return 429 and Retry-After. Review these values under expected load. This control resets on restart and is independent across replicas. Check upstream protections before scaling. Configure aggregate error rates and latency at the proxy without recording cookies or query strings. Monitor dispatch warnings until a durable notification backlog exists.

## Encrypted backups and restoration practice

Use a version-compatible pg_dump, a restricted `PGSERVICE` connection, an existing absolute `BACKUP_DIR` outside the checkout and an `AGE_RECIPIENT` public key whose private key is held separately. Run `bash ops/backup.sh` on a protected backup host with age installed. Schedule backups against the approved recovery point target and replicate encrypted archives off-host. Keep retention and access separate from the app. Verify provider snapshots and object versioning independently.

Rehearse monthly using a trusted archive and a separate Docker host. The drill creates a temporary network-isolated PostgreSQL 16 container, checks migration state and file references, reports counts and duration, and removes the drill container and its anonymous volume.

```sh
set -o pipefail
age -d -i "$RECOVERY_KEY_FILE" "$ARCHIVE" | bash ops/restore-drill.sh
```

Compare counts to the source snapshot. Verify downloaded samples from a restored Cloudinary product environment independently. Record the latest recoverable time, elapsed time and evidence against the agreed recovery objectives. The SQL drill alone cannot establish recovery of object bytes.
