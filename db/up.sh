#!/usr/bin/env bash
# 빈 로컬 Postgres를 켜고 DB 파일을 차례로 올린다. 주소: postgres://postgres@localhost:5499/postgres
set -e
here=$(cd "$(dirname "$0")" && pwd); D=${PGTMP:-/tmp/dt-pg}; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
su postgres -c "$B/pg_ctl -D $D stop -m immediate" >/dev/null 2>&1 || true
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
su postgres -c "$B/initdb -D $D -A trust -U postgres >/dev/null && $B/pg_ctl -D $D -o '-p 5499 -k /tmp' -l $D/log -w start >/dev/null"
run() { psql -q -v ON_ERROR_STOP=1 -h localhost -p 5499 -U postgres "$@" >/dev/null; }
run -f "$here/test-stub.sql"
for f in "$here"/[0-9]_*.sql; do sed '/create extension if not exists pg_cron/d' "$f" | run -f -; done
