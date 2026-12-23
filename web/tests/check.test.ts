import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCheck, cost, monthCost, parseNumber, remaining, runCheck, suggestTimes, timeProblem } from '../lib/check.ts';
import { emptyStore, makeSample } from '../lib/sample.ts';
import { emptyForm, toMessage } from '../lib/writing.ts';

const now = new Date('2026-12-23T12:00:00+09:00');
const t = (s: string) => `2026-12-${s}:00+09:00`;

test('보낼 시각 경계: 08:00~20:50, 5분 단위', () => {
  assert.equal(timeProblem(t('24T08:00'), now), null);
  assert.equal(timeProblem(t('24T20:50'), now), null);
  assert.equal(timeProblem(t('24T07:55'), now), 'closed');
  assert.equal(timeProblem(t('24T20:55'), now), 'closed');
  assert.equal(timeProblem(t('24T21:30'), now), 'closed');
  assert.equal(timeProblem(t('24T11:32'), now), 'step');
  assert.equal(timeProblem(t('23T12:00'), now), 'past');
  assert.equal(timeProblem(null, now), 'none');
});
test('가까운 시각 권하기', () => {
  assert.deepEqual(suggestTimes(t('24T21:30'), now), [t('24T20:50'), t('25T08:00')]);
  assert.deepEqual(suggestTimes(t('25T02:00'), now), [t('24T20:50'), t('25T08:00')]);
  assert.deepEqual(suggestTimes(t('24T02:00'), new Date('2026-12-23T23:00:00+09:00')), [t('24T08:00')]);
  assert.deepEqual(suggestTimes(t('24T11:32'), now), [t('24T11:30'), t('24T11:35')]);
  assert.deepEqual(suggestTimes(null, now), [t('24T11:00'), t('25T11:00')]);
  assert.deepEqual(suggestTimes(t('24T11:00'), now), []);
});
test('광고: 남은 것이 있으면 준비 됨이 될 수 없다', () => {
  const ctx = { store: emptyStore, consents: makeSample('2026-12-23').consents, messages: [], now };
  const m = toMessage({ ...emptyForm, title: '[메뉴] 할인', body: '와인 한 잔', date: '2026-12-24', time: '21:30' }, 'x', now);
  const items = runCheck(m, ctx);
  assert.deepEqual(remaining(items).map((i) => i.id), ['blank', 'sender', 'adflag', 'consent', 'time']);
  assert.match(items.find((i) => i.id === 'consent')!.detail, /64명/);
  assert.ok(items.some((i) => i.id === 'adult'));
  assert.equal(applyCheck(m, items, true).state, 'needs_check');
  const ok = { ...m, title: '빵 할인', body: '오세요', sendAt: t('24T11:00'), check: { adFlag: true, consent: true } };
  const done = runCheck(ok, { ...ctx, store: { ...emptyStore, sender: '빵집', phone: '02' }, messages: [{ ...ok, id: 'y', name: '다른 광고' }] });
  assert.equal(remaining(done).length, 0);
  assert.ok(done.some((i) => i.id === 'sameday'));
  assert.equal(applyCheck(ok, done, true).state, 'ready');
});
test('안내: 광고로 보이는 말이 있으면 확인을 받는다', () => {
  const ctx = { store: emptyStore, consents: [], messages: [], now };
  const m = toMessage({ ...emptyForm, kind: 'info', title: '쉬어요', body: '쿠폰은 다음 주에', date: '2026-12-24', time: '10:00' }, 'x', now);
  assert.deepEqual(remaining(runCheck(m, ctx)).map((i) => i.id), ['kind']);
  assert.equal(remaining(runCheck({ ...m, check: { notAd: true } }, ctx)).length, 0);
});
test('비용: 모르면 계산하지 않는다', () => {
  assert.equal(cost(15, 1240), 18600);
  assert.equal(cost(null, 1240), null);
  assert.equal(parseNumber('1,240'), 1240);
  assert.equal(parseNumber('약 15'), null);
  assert.equal(parseNumber(''), null);
  const { messages } = makeSample('2026-12-23');
  const dec = monthCost(messages, '2026-12', 10);
  assert.deepEqual(dec, { total: (820 + 1240 + 1240 + 820) * 10, unknown: 0 });
  assert.equal(monthCost(messages, '2026-11', 10).total, null);
});
