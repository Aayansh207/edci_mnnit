#!/usr/bin/env bash
# Pipe a PostgreSQL custom-format archive to an isolated, networkless instance.
set -euo pipefail
name=edci-recovery-$$-$RANDOM
started=$SECONDS
docker run -d --network none --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_DB=drill postgres:16-alpine >/dev/null
trap 'docker rm -fv "$name" >/dev/null' EXIT
for attempt in {1..60}; do
  if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres -d drill >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$name" pg_restore --exit-on-error --no-owner --no-privileges -U postgres -d drill
docker exec -i "$name" psql -v ON_ERROR_STOP=1 -U postgres -d drill <<'SQL'
SELECT count(*) AS applied_migrations, max(finished_at) AS last_migration FROM _prisma_migrations WHERE finished_at IS NOT NULL;
SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM applications) AS applications,
       (SELECT count(*) FROM student_resumes) AS resumes, (SELECT count(*) FROM files) AS files;
DO $$
BEGIN
  IF EXISTS (SELECT FROM student_resumes r LEFT JOIN files f ON r."fileId"=f.id WHERE f.id IS NULL)
    OR EXISTS (SELECT FROM applications a LEFT JOIN student_resumes r ON a."resumeId"=r.id WHERE r.id IS NULL)
    OR EXISTS (SELECT FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL)
  THEN RAISE EXCEPTION 'Broken file reference or incomplete migration'; END IF;
END $$;
SQL
echo "Restore drill completed in $((SECONDS-started)) seconds"
