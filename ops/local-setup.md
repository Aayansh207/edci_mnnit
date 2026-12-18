# Run the EDCI portal locally

Install Git, Node 22.12+ (22 LTS), npm and Docker with Compose v2. Use a Unix shell or WSL.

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

Visit http://localhost:3000. In another terminal run `npm run smoke`. Prisma generation runs before dev and build. There is no seed script in this schema. Apply committed migrations again after pulling new ones. Never run migration reset on shared data.

## Production-like local test

Stop the dev server before claiming port 3000. Run `npm run docker:up` or `docker compose up -d --build --wait`. The migration container exits successfully before web starts. Inspect `docker compose ps -a` and `docker compose logs --tail 100 migrate web`. Rebuild after changing the Clerk publishable key. To stop without removing data, run `docker compose down`.

If 5432 is occupied change POSTGRES_PORT and DATABASE_URL together. Compose uses db:5432 internally. Set POSTGRES_VOLUME to a unique name when testing a separate database. A fresh volume needs a new migration run.

## Before a PR to dev

Run `npm run generate`, `npm run lint`, `npm run typecheck`, `npm test` and the container smoke test. The CI configuration checks JS and TS modules and deployment scripts. JSX is linted and built. The existing JSX type errors need component-owner review. See [deployment](deployment.md) for release checks.
