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
