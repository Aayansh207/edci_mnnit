# Run the EDCI portal locally

Install Git, Node 22.24 or Node 24, npm and Docker with Compose v2. Use a Unix shell or WSL.

```sh
git clone -b dev https://github.com/Aayansh207/edci_mnnit.git
cd edci_mnnit
cp .env.example .env
openssl rand -hex 24
```

Put the generated password in both POSTGRES_PASSWORD and DATABASE_URL. Use the existing password for an existing database volume. Add a matching pair of development keys from the team's Clerk instance. Keep local configuration in .env so Prisma, Next and Compose agree. Do not share this file.

## Development with hot reload

```sh
npm ci
docker compose up -d --wait db
npm run migrate
npm run dev
```

Visit http://localhost:3000. In another terminal run `npm run smoke`. Prisma generation runs before dev and build. Apply committed migrations again after pulling new ones. Never run migration reset on shared data.

## Institute branches and file storage

Native and Docker migrations populate an empty branch table from `prisma/branches.mnnit.json`. Existing catalogues are left unchanged, including disabled branches. Run `npm run db:seed:preview` to review additions and name changes before using `npm run db:seed` on an existing catalogue.

For a custom import, prepare a JSON array with unique codes. This example is for disposable tests only.

```json
[{"code":"TEST","name":"Test Branch"}]
```

Run `npm run branches:import -- /path/to/approved.json` to preview, then repeat with `--apply` to save. Existing active records with matching names are preserved. Conflicting names and disabled codes stop the transaction. Never import the test row into a shared database.

Cloudinary is the default for native development and Compose. Copy the cloud name, API key and API secret from your Cloudinary product environment into `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in the ignored `.env`. Set `STORAGE_SIGNED_URL_SECRET` once using `openssl rand -hex 32`. Restart the app or recreate the web container after configuration changes. Missing Cloudinary settings return 503 for file operations. The app never falls back to writing a private file locally on provider failure.

For offline tests only, explicitly choose `STORAGE_DRIVER=filesystem`. Native tests use `~/.local/share/edci/files` or an absolute `STORAGE_DIRECTORY` outside the checkout. Compose uses a named volume at `/var/lib/edci/files`. The isolated integration harness uses temporary files. Switching drivers does not migrate existing objects. Always pair each database with the correct storage location.

- Run `npm run storage:check` for an independent write, read, duplicate-write refusal and deletion check. Run `npm run storage:cleanup` periodically for expired reservations and failed deletions.
- For Compose use `docker compose run --rm --build --no-deps operations check`. Repeat with `cleanup` or `metrics` as needed. Keep the database running for those commands.
- Follow [the API contract](../docs/api-contracts.md) for reserve, raw PUT, complete and download. The app proxies bytes over the same origin. No direct browser access to Cloudinary is needed. A completed résumé is immutable. The SQL migration does not reconstruct missing bytes for legacy metadata.

## Repeatable tests

With the local database running, use `npm run generate` then `npm run test:integration`. The harness connects only to loopback using POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_PORT. It creates and removes a separate randomly named database per suite and uses temporary storage. The local role needs database creation rights. Do not run the individual verify scripts against shared databases. Authentication is simulated in these tests.

The native server binds to IPv4 loopback. Both `APP_URL=http://127.0.0.1:3000 npm run smoke` and `APP_URL=http://localhost:3000 npm run smoke` should pass. The development middleware collapses exact self-rewrites while retaining auth headers. Check only one server owns the port if either address fails. Use a consistent browser origin for Clerk cookies.

## Production-like local test

Stop the dev server before claiming port 3000. Run `npm run docker:up` or `docker compose up -d --build --wait`. The migration container exits successfully before web starts. Inspect `docker compose ps -a` and `docker compose logs --tail 100 migrate web`. Rebuild after changing the Clerk publishable key. To stop without removing data, run `docker compose down`.

If 5432 is occupied change POSTGRES_PORT and DATABASE_URL together. Compose uses db:5432 internally. Set POSTGRES_VOLUME to a unique name when testing a separate database. A fresh volume needs a new migration run.

## Before a PR to dev

Run `npm run generate`, `npm run lint`, `npm run typecheck`, `npm test` and the container smoke test. The CI configuration checks JS and TS modules and deployment scripts. JSX is linted and built. The existing JSX type errors need component-owner review. See [deployment](deployment.md) for release checks.
