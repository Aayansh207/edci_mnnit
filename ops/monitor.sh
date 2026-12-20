#!/usr/bin/env bash
# Run outside the app host. A nonzero exit signals the monitoring service.
set -euo pipefail
origin=${APP_URL:?Set APP_URL}
[[ "$origin" =~ ^https://[a-zA-Z0-9.-]+$ || "$origin" =~ ^http://(127\.0\.0\.1|localhost):[0-9]+$ ]] || exit 2
for attempt in 1 2 3; do
  if curl -fsS --max-time 10 "$origin/api/health" | node -e '
    const data=JSON.parse(require("node:fs").readFileSync(0,"utf8") || "{}");
    if (data.status !== "healthy" || data.services?.database !== "connected") process.exit(1);
    console.log(JSON.stringify({event:"ready",databaseMs:data.latency?.databaseMs}));
  '; then exit 0; fi
  if [[ $attempt != 3 ]]; then sleep 5; fi
done
echo "ALERT: portal readiness failed three times" >&2
exit 1
