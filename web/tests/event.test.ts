import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { benefit, cond, offOf, orderProblem, phoneOf, phonesIn, title, type Order } from '../lib/event.ts';
import { readText, readXlsx } from '../lib/sheet.ts';
import { peopleContent, sendPeople, type PeopleJob } from '../lib/sendgo.ts';

const o: Order = { shop: '가', kind: 'won', val: 2000, gift: '', cap: 0, min: 10000, qty: 100, from: '2026-12-24', to: '2027-01-07', need: 0 };
test('주문의 틀린 칸을 찾는다', () => {
  assert.equal(orderProblem(o, '2026-12-24'), null);
  for (const [x, at] of [[{ shop: ' ' }, 'shop'], [{ val: 0 }, 'val'], [{ kind: 'pct', val: 10, cap: 0 }, 'cap'], [{ kind: 'gift' }, 'gift'], [{ min: 1000 }, 'min'], [{ qty: 10001 }, 'qty'], [{ qty: NaN }, 'qty'], [{ to: '2026-12-01' }, 'to']] as const) assert.equal(orderProblem({ ...o, ...x } as Order, '2026-12-24')?.at, at);
});
test('적립식 주문', () => {
  const s: Order = { ...o, kind: 'gift', val: 0, gift: '커피 1잔', min: 0, need: 10 };
  assert.equal(orderProblem(s, '2026-12-24'), null); for (const need of [1, 21, NaN, 2.5]) assert.equal(orderProblem({ ...s, need }, '2026-12-24')?.at, 'need');
  assert.equal(title(s), '10번 오면 커피 1잔 무료'); assert.equal(cond(s), '한 번 올 때 도장 1개'); assert.equal(cond({ ...s, min: 4000 }), '4,000원 이상 살 때마다 도장 1개');
  assert.match(peopleContent({ shop: '가', title: title(s), head: '', min: 0, to: '2027-01-07', need: 10 }), /한 번 올 때 도장 1개, 2027\.01\.07까지/);
});
test('할인 계산', () => {
  assert.equal(offOf(o, 12000), 2000); assert.equal(offOf(o, 1500), 1500);
  assert.equal(offOf({ kind: 'pct', val: 10, cap: 5000 }, 12345), 1234); assert.equal(offOf({ kind: 'pct', val: 10, cap: 5000 }, 1_000_000), 5000); assert.equal(offOf({ kind: 'gift', val: 0, cap: 0 }, 9999), 0);
  assert.equal(benefit({ kind: 'gift', val: 0, gift: '음료 1잔' }), '음료 1잔 무료');
});
test('여러 모양의 번호', () => { for (const s of ['010-0000-1001', '01000001001', '1000001001', '+82 10-0000-1001', '010 0000 1001', '821000001001']) assert.equal(phoneOf(s), '01000001001', s); for (const s of ['02-123-4567', '010-0000-12', '2026-12-24', '']) assert.equal(phoneOf(s), null, s); });
test('엑셀과 CSV에서 번호만 읽는다', async () => {
  const f = readFileSync(new URL('./people.xlsx', import.meta.url)); const rows = await readXlsx(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
  assert.deepEqual(phonesIn(rows), ['01000001001', '01000001002', '01000001003', '01000001001', '010000012', '01000001005']);
  assert.deepEqual(phonesIn(readText('이름,번호,가입\r\n"가","010-0000-1001",2026-01-02\r\n\r\n나,1000001002,')), ['01000001001', '01000001002']);
});
const job: PeopleJob = { id: 'abcdefgh', shop: '행복분식', title: '2,000원 할인', head: '', min: 10000, to: '2027-01-07', keys: { accessKey: 'a', secretKey: 'b', senderKey: 'c' }, people: [{ id: '1', key: 'k1', phone: '01000001001' }, { id: '2', key: 'k2', phone: '01000001002' }] };
const fake = (over: Record<string, () => Response> = {}) => { const calls: [string, Record<string, unknown>][] = []; const f = (async (u: string, i: RequestInit) => { const path = String(u).split('/v2')[1]; calls.push([path, i.body ? JSON.parse(String(i.body)) : {}]); return over[path]?.() ?? Response.json({ data: { token: 't', template: { uuid: 'u' } } }); }) as unknown as typeof fetch; return { f, calls }; };
test('한 명씩 다른 링크로 보내고, 문구는 한 번만 등록한다', async () => {
  assert.equal(peopleContent(job), '행복분식 2,000원 할인\n10,000원 이상 살 때, 2027.01.07까지\n\n쿠폰 받기: https://dangoltalk.vercel.app/e/#{var1}');
  const { f, calls } = fake(); const seen = new Map(); assert.equal((await sendPeople(job, seen, f)).status, 'sent'); assert.equal((await sendPeople(job, seen, f)).status, 'sent');
  assert.equal(calls.filter(([p]) => p === '/brand-templates').length, 1);
  const s = calls.find(([p]) => p === '/brand-messages/send')![1]; assert.deepEqual(s.contacts, [{ contact: '01000001001', var1: 'k1' }, { contact: '01000001002', var1: 'k2' }]); assert.equal(s.adFlag, 'Y'); assert.equal(s.targeting, 'I');
});
test('보내기 전 오류는 실패, 답이 없으면 모름', async () => {
  assert.equal((await sendPeople(job, new Map(), fake({ '/token': () => Response.json({}, { status: 401 }) }).f)).status, 'failed');
  assert.equal((await sendPeople(job, new Map(), fake({ '/brand-messages/send': () => Response.json({}, { status: 500 }) }).f)).status, 'unknown');
  assert.equal((await sendPeople({ ...job, keys: null }, new Map(), fake().f)).status, 'failed');
});
