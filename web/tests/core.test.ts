import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, consentDeadline, consentStatus, couponRate, kstDate, nextMessage, sentWithin, summarize } from '../lib/core.ts';
import { makeSample } from '../lib/sample.ts';

const c = (consentedAt: string | null, confirmedAt: string | null = null) => ({ consentedAt, confirmedAt });

test('2025-01-10 동의는 2027-01-09 까지 확인', () => {
  assert.equal(consentDeadline(c('2025-01-10')), '2027-01-09');
  assert.equal(consentDeadline(c('2024-02-29')), '2026-02-28');
  assert.equal(consentDeadline(c('2023-01-10', '2025-01-05')), '2027-01-04');
});
test('동의 상태: 경계일과 모르는 날짜', () => {
  assert.equal(consentStatus(c('2025-01-10'), '2026-12-09'), 'ok');
  assert.equal(consentStatus(c('2025-01-10'), '2026-12-10'), 'due');
  assert.equal(consentStatus(c('2025-01-10'), '2027-01-09'), 'due');
  assert.equal(consentStatus(c('2025-01-10'), '2027-01-10'), 'overdue');
  assert.equal(consentStatus(c(null), '2026-12-09'), 'unknown');
});
test('쿠폰 사용률 3.8%, 모르는 값은 0 이 아니다', () => {
  assert.equal((couponRate(186, 4960)! * 100).toFixed(1), '3.8');
  assert.equal(couponRate(10, null), null);
  assert.equal(couponRate(10, 0), null);
});
test('한국 날짜는 밤 12시에 바뀐다', () => {
  assert.equal(kstDate('2026-12-23T14:59:59Z'), '2026-12-23');
  assert.equal(kstDate('2026-12-23T15:00:00Z'), '2026-12-24');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});
test('예시 데이터 합계와 다음 메시지', () => {
  const { messages } = makeSample('2026-12-23');
  const m30 = summarize(sentWithin(messages, '2026-12-23', 30));
  assert.deepEqual([m30.count, m30.delivered, m30.coupons, m30.sales], [2, 2060, 94, 1500000]);
  const all = summarize(sentWithin(messages, '2026-12-23', null));
  assert.equal(all.coupons, 186);
  assert.equal(all.rate, 94 / 2060); // 보낸 수를 모르는 메시지는 사용률에서 뺀다
  assert.equal(nextMessage(messages, new Date('2026-12-23T12:00:00+09:00'))!.id, 's1');
  assert.equal(summarize([]).sales, null);
});
