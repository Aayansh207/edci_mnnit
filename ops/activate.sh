#!/usr/bin/env bash
# Run on the target host. An application rollback never reverses a migration.
set -euo pipefail
sha=${1:?Supply a release commit}
[[ $sha =~ ^[0-9a-f]{40}$ ]]
config=/etc/edci/runtime.env
for key in DATABASE_URL CLERK_SECRET_KEY NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET STORAGE_SIGNED_URL_SECRET; do
  grep -q "^${key}=." "$config" || { echo "Missing $key"; exit 1; }
done
grep -qx 'STORAGE_DRIVER=cloudinary' "$config" || { echo "Hosted releases need private Cloudinary storage"; exit 1; }
grep -q '^DATABASE_URL=.' /etc/edci/migrate.env
for image in web migrate ops; do
  docker image inspect "edci-$image:$sha" >/dev/null
done

# Check Cloudinary permissions and overwrite protection while the previous version is still serving.
docker run --rm --env-file "$config" "edci-ops:$sha" check
docker run --rm --env-file /etc/edci/migrate.env "edci-migrate:$sha"

exists() { docker container inspect "$1" >/dev/null 2>&1; }
rollback() {
  trap - ERR
  echo "Release failed, restoring previous application if present"
  if exists edci-web; then docker rm -f edci-web; fi
  if exists edci-previous; then
    docker rename edci-previous edci-web
    docker update --restart=unless-stopped edci-web
    docker start edci-web
  fi
  exit 1
}

if exists edci-web; then
  if exists edci-previous; then docker rm -f edci-previous; fi
  docker stop edci-web
  docker rename edci-web edci-previous || { docker start edci-web; exit 1; }
  trap rollback ERR
  docker update --restart=no edci-previous
fi

trap rollback ERR
docker run -d --restart=unless-stopped --name edci-web --env-file "$config" \
  --label "edci.release=$sha" --env "RELEASE_SHA=$sha" \
  --log-opt max-size=10m --log-opt max-file=3 \
  -p 127.0.0.1:3000:3000 "edci-web:$sha"
for attempt in {1..30}; do
  if [[ $(docker inspect -f '{{.State.Health.Status}}' edci-web) == healthy ]]; then
    echo "Healthy release $sha"
    exit 0
  fi
  sleep 2
done
rollback
