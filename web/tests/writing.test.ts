import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, acceptDraft, adWords, blanks, checkForm, emptyForm, fillStore, toForm, toMessage } from '../lib/writing.ts';

const now = new Date('2026-12-23T12:00:00+09:00');
const ok = { ...emptyForm, title: '소금빵', body: '두 개 사면 하나 더' };

test('필수 칸, 길이, 지난 시각', () => {
  assert.deepEqual(checkForm(ok, now), {});
  assert.deepEqual(Object.keys(checkForm(emptyForm, now)), ['title', 'body']);
  assert.ok(checkForm({ ...ok, title: '가'.repeat(41) }, now).title);
  assert.equal(checkForm({ ...ok, title: '가'.repeat(40), body: '가'.repeat(1000) }, now).body, undefined);
  assert.ok(checkForm({ ...ok, date: '2026-12-24' }, now).when);
  assert.ok(checkForm({ ...ok, date: '2026-12-23', time: '12:00' }, now).when);
  assert.equal(checkForm({ ...ok, date: '2026-12-23', time: '12:01' }, now).when, undefined);
});
test('저장했다 다시 열어도 한국 시각이 같다', () => {
  const f = { ...ok, name: '행사', target: '채널 친구 전체', date: '2027-01-01', time: '08:30' };
  const m = toMessage(f, 'x', now);
  assert.equal(m.sendAt, '2027-01-01T08:30:00+09:00');
  assert.deepEqual(toForm(m), f);
  assert.equal(toMessage(ok, 'x', now).name, '소금빵');
  assert.equal(toForm(toMessage(ok, 'x', now)).target, '');
});
test('빈칸과 광고로 볼 수 있는 말 찾기', () => {
  assert.deepEqual(blanks('[메뉴] 할인, [메뉴]와 [기간]'), ['[메뉴]', '[기간]']);
  assert.deepEqual(adWords('쿠폰 10 % 할인, 2+1'), ['쿠폰', '10%', '할인', '2+1']);
  assert.deepEqual(adWords('1월 1일은 쉬어요'), []);
  assert.equal(fillStore('{가게}예요', '단골빵집'), '단골빵집예요');
  for (const t of TEMPLATES) if (t.kind === 'info') assert.deepEqual(adWords(t.title + t.body), []);
});
test('AI 초안: 적지 않은 숫자가 있으면 버린다', () => {
  assert.ok(acceptDraft({ title: '소금빵 2+1', body: '토요일까지예요' }, '소금빵 2+1'));
  assert.ok(acceptDraft({ title: '1,000원 할인', body: '오세요' }, '1000원 할인'));
  assert.ok(!acceptDraft({ title: '30% 할인', body: '오세요' }, '소금빵 할인'));
  assert.ok(!acceptDraft({ title: '제목만' }, '소금빵'));
});
