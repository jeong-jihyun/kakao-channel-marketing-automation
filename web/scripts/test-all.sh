#!/usr/bin/env bash
# 모든 시험을 한 번에: bash scripts/test-all.sh
set -u
export CHROMIUM_PATH=${CHROMIUM_PATH:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
npx tsc --noEmit && npm test 2>&1 | grep -E '^# (pass|fail)|^not ok' && npm run build >/tmp/build.log 2>&1 || { tail -20 /tmp/build.log; exit 1; }
up() { stop; node tests/fake-db.mjs & DB=$!; env SUPABASE_URL=http://localhost:4010 "$@" node node_modules/next/dist/bin/next start >/dev/null 2>&1 & APP=$!; sleep 5; }
stop() { [ -n "${DB:-}" ] && kill "$DB" 2>/dev/null; [ -n "${APP:-}" ] && { pkill -P "$APP" 2>/dev/null; kill "$APP" 2>/dev/null; }; sleep 1; }
trap stop EXIT
up KAKAO_CLIENT_ID=x KAKAO_CLIENT_SECRET=y
for t in sync kakao; do node tests/$t.mjs 2>&1 | head -12; done
npm run -s check:layout | tail -2
up KAKAO_CLIENT_ID=
for t in loop flow fill; do node tests/$t.mjs 2>&1 | head -12; done
# 쿠폰 행사는 진짜 DB 규칙으로 시험한다 (로컬 Postgres)
stop; DB=; APP=
for f in test.sql test-events.sql test-stamps.sql; do bash ../db/up.sh && psql -q -v ON_ERROR_STOP=1 -h localhost -p 5499 -U postgres -f ../db/$f 2>&1 | grep -E 'NOTICE|ERROR'; done
for w in 320 390 884 1280; do bash ../db/up.sh; node tests/real-db.mjs & DB=$!; env SUPABASE_URL=http://localhost:4011 node node_modules/next/dist/bin/next start >/dev/null 2>&1 & APP=$!; sleep 5; echo "폭 $w"; W=$w node tests/event.mjs 2>&1 | head -8; stop; bash ../db/up.sh; node tests/real-db.mjs & DB=$!; env SUPABASE_URL=http://localhost:4011 node node_modules/next/dist/bin/next start >/dev/null 2>&1 & APP=$!; sleep 5; W=$w node tests/stamp.mjs 2>&1 | head -8; stop; done
