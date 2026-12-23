import test from 'node:test';
import assert from 'node:assert/strict';
import { broadcast } from '../lib/sendgo.ts';

const keys = { accessKey: 'access', secretKey: 'secret', senderKey: 'channel' };
const m = { id: '12345678-aaaa', kind: 'ad' as const, title: '소금빵 2+1', body: '오세요' };
type Step = [number, unknown] | Error;
function fake(...steps: Step[]) {
  const calls: { url: string; auth: string; body: Record<string, unknown> | null }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, auth: (init.headers as Record<string, string>).Authorization, body: init.body ? JSON.parse(String(init.body)) : null });
    const s = steps[calls.length - 1];
    if (s instanceof Error) throw s;
    return new Response(JSON.stringify(s[1]), { status: s[0] });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const token: Step = [200, { data: { token: 'T' } }];
const made: Step = [201, { data: { template: { uuid: 'U' } } }];

test('채널 친구 전체에게 전화번호 없이 보낸다', async () => {
  const { f, calls } = fake(token, made, [200, { data: { campaignId: 'C' } }]);
  assert.deepEqual(await broadcast(keys, m, f), { status: 'sent', providerId: 'C', error: null });
  assert.deepEqual(calls.map((c) => c.url.replace('https://api.sendgo.io/api/v2', '')), ['/token', '/brand-templates', '/brand-messages/send']);
  assert.equal(calls[0].auth, 'Basic ' + Buffer.from('access:secret').toString('base64'));
  assert.equal(calls[2].auth, 'Bearer T');
  const b = calls[2].body!;
  assert.deepEqual([b.targeting, b.adFlag, b.friendTemplateUuid, b.kakaoSenderKey, 'contacts' in b], ['F', 'Y', 'U', 'channel', false]);
});
test('보내기 전 오류와 거절은 실패, 답이 없으면 모름', async () => {
  assert.equal((await broadcast(keys, m, fake([401, { code: 'INVALID_ACCESS_KEY' }]).f)).status, 'failed');
  assert.equal((await broadcast(keys, m, fake(token, new Error('끊김')).f)).status, 'failed');
  assert.equal((await broadcast(keys, m, fake(token, made, [422, { message: '잔액 부족' }]).f)).status, 'failed');
  assert.equal((await broadcast(keys, m, fake(token, made, [500, {}]).f)).status, 'unknown');
  assert.equal((await broadcast(keys, m, fake(token, made, new Error('timeout')).f)).status, 'unknown');
});
test('안내 메시지는 광고 표시 없이', async () => {
  const { f, calls } = fake(token, made, [200, {}]);
  await broadcast(keys, { ...m, kind: 'info' }, f);
  assert.equal(calls[2].body!.adFlag, 'N');
});
