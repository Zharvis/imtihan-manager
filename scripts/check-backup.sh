#!/usr/bin/env bash
# Restores a backup into a throwaway Postgres container and counts its rows.
# Usage: scripts/check-backup.sh <file>   (pg_dump, custom or plain, may be gzipped)
set -euo pipefail

file=${1:?Usage: scripts/check-backup.sh <backup file>}
[ -r "$file" ] || { echo "Can't read $file" >&2; exit 1; }

name="backup-check-$$"
trap 'docker rm -fv "$name" >/dev/null 2>&1' EXIT
docker run -d --name "$name" --network none \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=app postgres:18-alpine >/dev/null

# Over TCP, because the image's setup phase answers only on the socket.
for _ in $(seq 60); do
  docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres && break
  sleep 0.5
done

read_backup() {
  if gzip -t "$file" 2>/dev/null; then gunzip -c "$file"; else cat "$file"; fi
}

docker exec -i "$name" sh -c 'cat > /tmp/backup' < <(read_backup)
if [ "$(docker exec "$name" head -c 5 /tmp/backup)" = PGDMP ]; then
  docker exec "$name" pg_restore -U postgres -d app --no-owner --no-acl --exit-on-error /tmp/backup
else
  docker exec "$name" psql -q -U postgres -d app -v ON_ERROR_STOP=1 -f /tmp/backup >/dev/null
fi

# Fails if a table is missing, as with a backup of the wrong database.
docker exec "$name" psql -U postgres -d app -v ON_ERROR_STOP=1 -c '
  select (select count(*) from organization) as organizations,
         (select count(*) from students) as students,
         (select count(*) from questions) as questions,
         (select count(*) from attempts) as attempts,
         (select max(started_at) from attempts) as newest_attempt'
echo "The backup restores. Check that the counts and the newest attempt look right."
