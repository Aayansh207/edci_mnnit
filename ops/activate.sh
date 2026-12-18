#!/usr/bin/env bash
# Run on the Lightsail host over SSH. Keep the previous container for rollback.
set -euo pipefail
sha=${1:?Supply a release commit}
[[ $sha =~ ^[0-9a-f]{40}$ ]]
config=/etc/edci/runtime.env
for key in DATABASE_URL CLERK_SECRET_KEY NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY; do
  grep -q "^${key}=." "$config" || { echo "Missing $key"; exit 1; }
done
docker image inspect "edci-web:$sha" >/dev/null
docker run --rm --env-file /etc/edci/migrate.env "edci-migrate:$sha"

if docker container inspect edci-web >/dev/null 2>&1; then
  docker rm -f edci-previous >/dev/null
  docker stop edci-web
  docker rename edci-web edci-previous
  docker update --restart=no edci-previous
fi

rollback() {
  docker rm -f edci-web || true
  if docker container inspect edci-previous >/dev/null 2>&1; then
    docker rename edci-previous edci-web
    docker update --restart=unless-stopped edci-web
    docker start edci-web
  fi
  exit 1
}
docker run -d --restart=unless-stopped --name edci-web --env-file "$config" \
  --log-opt max-size=10m --log-opt max-file=3 \
  -p 127.0.0.1:3000:3000 "edci-web:$sha" || rollback
for attempt in {1..30}; do
  if [[ $(docker inspect -f '{{.State.Health.Status}}' edci-web) == healthy ]]; then
    echo "Healthy release $sha"
    exit 0
  fi
  sleep 2
done
echo "Readiness failed, reverting application"
rollback
