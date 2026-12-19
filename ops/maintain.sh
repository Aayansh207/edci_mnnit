#!/usr/bin/env bash
# Run via a host timer. Use the operations image matching the active release.
set -euo pipefail
sha=$(docker inspect -f '{{ index .Config.Labels "edci.release" }}' edci-web)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
case "${1:-}" in
  cleanup|check|metrics) docker run --rm --env-file /etc/edci/runtime.env "edci-ops:$sha" "$1" ;;
  *) echo "Use cleanup, check or metrics" >&2; exit 2 ;;
esac
