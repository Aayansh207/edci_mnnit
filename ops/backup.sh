#!/usr/bin/env bash
# PGSERVICE selects a restricted backup account. Only encrypted archives reach disk.
set -euo pipefail
umask 077
: "${PGSERVICE:?Set the PostgreSQL backup service name}"
: "${AGE_RECIPIENT:?Set the recovery operator public age recipient}"
: "${BACKUP_DIR:?Choose the encrypted archive destination outside the checkout}"
[[ "$BACKUP_DIR" == /* && -d "$BACKUP_DIR" && "$AGE_RECIPIENT" == age1* ]]
file=$(mktemp "$BACKUP_DIR/.edci-XXXXXXXX")
trap 'rm -f "$file"' EXIT
pg_dump --format=custom --no-owner --no-acl | age -r "$AGE_RECIPIENT" > "$file"
test -s "$file"
target="$BACKUP_DIR/edci-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump.age"
mv "$file" "$target"
echo "Encrypted archive ready: $(basename "$target")"
