import test from 'node:test';
import assert from 'node:assert/strict';
import { sendToMe, talkText } from '../lib/kakao.ts';

const m = { title: '소금빵', body: '오세요', coupon: '커피 무료', code: 'abcdefabcdef' };
const fake = (tokenRes: [number, object], sendRes: [number, object] | Error, seen: string[] = []) => (async (u: string, init: RequestInit) => {
  seen.push(`${u} ${decodeURIComponent(String(init.body))}`);
  const r = u.includes('/oauth/token') ? tokenRes : sendRes;
  if (r instanceof Error) throw r;
  return new Response(JSON.stringify(r[1]), { status: r[0] });
}) as unknown as typeof fetch;
const ok: [number, object] = [200, { access_token: 'a', refresh_token: 'new', scope: 'talk_message' }];

test('200자를 넘지 않고 쿠폰은 남긴다', () => {
  const t = talkText({ title: '가'.repeat(40), body: '나'.repeat(900), coupon: '다'.repeat(40) });
  assert.equal(t.length, 200); assert.match(t, /…\n\n쿠폰: 다{40}$/);
  assert.equal(talkText(m), '소금빵\n\n오세요\n\n쿠폰: 커피 무료');
});
test('보내면 새 토큰을 돌려주고 손님 화면 주소를 단다', async () => {
  const seen: string[] = [];
  assert.deepEqual(await sendToMe('r', m, fake(ok, [200, { result_code: 0 }], seen)), { status: 'sent', providerId: null, error: null, refresh: 'new' });
  assert.match(seen[1], /\/c\/abcdefabcdef/);
});
test('로그인이 풀린 것과 답이 없는 것을 구분한다', async () => {
  assert.equal((await sendToMe('r', m, fake([400, { error: 'invalid_grant' }], ok))).error, 'KAKAO_LOGIN');
  assert.equal((await sendToMe('r', m, fake([500, {}], ok))).error, 'KAKAO_DOWN');
  assert.equal((await sendToMe('r', m, fake(ok, [403, { code: -402 }]))).error, 'KAKAO_LOGIN');
  assert.equal((await sendToMe('r', m, fake(ok, new Error('timeout')))).status, 'unknown');
});
