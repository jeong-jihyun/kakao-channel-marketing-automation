import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, shouldSave } from '../lib/merge.ts';
import { emptyStore, makeSample, sampleStore } from '../lib/sample.ts';
import type { AppData, Message } from '../lib/types.ts';

const m = (id: string, updatedAt: string, x: Partial<Message> = {}) => ({ id, name: id, kind: 'ad', title: id, body: '', state: 'draft', target: '', sendAt: null, updatedAt, missing: [], result: null, ...x }) as Message;
const d = (messages: Message[], x: Partial<AppData> = {}): AppData => ({ sample: false, touched: true, store: emptyStore, messages, consents: [], templates: [], ...x });

test('손대지 않은 예시는 올리지 않는다', () => {
  assert.equal(shouldSave(d([], { sample: true, touched: false })), false);
  assert.equal(shouldSave(d([], { sample: true, touched: true })), true);
});
test('나중에 고친 쪽을 쓰고, 한쪽에만 있는 것은 남긴다', () => {
  const r = merge(d([m('a', '2026-12-24T10:00:00+09:00', { title: '옛' }), m('s', '2026-01-01')]), d([m('a', '2026-12-24T02:00:00Z', { title: '새' }), m('l', '2026-01-01')]));
  assert.deepEqual(r.messages.map((x) => x.id), ['a', 'l', 's']); assert.equal(r.messages[0].title, '새');
});
test('보낸 메시지는 고친 시각과 상관없이 보낸 것으로 남는다', () => {
  assert.equal(merge(d([m('a', '2026-01-01', { state: 'sent' })]), d([m('a', '2026-02-01')])).messages[0].state, 'sent');
});
test('내 가게가 있으면 예시와 예시 가게 이름이 섞이지 않는다', () => {
  const s = makeSample('2026-12-24');
  const r = merge(d([m('a', '2026-01-01')], { store: { ...emptyStore, name: '내 가게' } }), d([m('b', '2026-01-01'), ...s.messages], { sample: true, store: sampleStore, consents: s.consents }));
  assert.deepEqual(r.messages.map((x) => x.id), ['b', 'a']); assert.equal(r.consents.length, 0); assert.equal(r.store.name, '내 가게');
});
