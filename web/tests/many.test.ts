import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMany, TRIAL, TRIAL_BOOKED } from '../lib/many.ts';
import { makeSample, sampleStore } from '../lib/sample.ts';
import { remaining, runCheck } from '../lib/check.ts';
import { consentStatus, kstDate, sentWithin } from '../lib/core.ts';
import { BODY_MAX, TITLE_MAX } from '../lib/writing.ts';

test('어느 날 채워도 데이터가 규칙에 맞는다', () => {
  for (const day of ['2026-12-24', '2027-01-01', '2027-02-28', '2028-02-29', '2027-07-31']) {
    const now = new Date(`${day}T09:00:00+09:00`);
    const d = makeMany(day, now); const all = [...makeSample(day).messages, ...d.messages];
    assert.equal(new Set(all.map((m) => m.id)).size, all.length, 'id 겹침');
    const sent = d.messages.filter((m) => m.state === 'sent');
    assert.ok(sent.length >= 45, `${day} 보낸 것 ${sent.length}`);
    for (const m of all) { assert.ok(m.title.length <= TITLE_MAX && m.body.length <= BODY_MAX); assert.ok((m.coupon ?? '').length <= 40); }
    for (const m of sent) { assert.ok(kstDate(m.sendAt!) < day); const r = m.result!; if (r.coupons !== null) assert.ok(r.coupons <= r.delivered!); }
    const left = (m: (typeof all)[number]) => remaining(runCheck(m, { store: sampleStore, consents: d.consents, messages: all, now }));
    for (const m of d.messages.filter((x) => x.state === 'ready')) assert.deepEqual(left(m).map((i) => i.label), [], `${day} ${m.name}`);
    for (const m of d.messages.filter((x) => x.state === 'needs_check')) { assert.ok(m.missing.length > 0, m.name); assert.deepEqual(left(m).map((i) => i.label), m.missing); }
    assert.deepEqual(new Set(d.consents.map((c) => consentStatus(c, day))), new Set(['ok', 'due', 'overdue', 'unknown']));
    assert.ok(sentWithin(all, day, 30).length < sentWithin(all, day, 90).length && sentWithin(all, day, 90).length < sentWithin(all, day, null).length);
    for (const [id, taken, used] of TRIAL) { assert.ok(all.find((m) => m.id === id)?.coupon, id); assert.ok(used <= taken && taken <= 20); }
    for (const id of TRIAL_BOOKED) assert.equal(all.find((m) => m.id === id)?.state, 'ready');
  }
});
