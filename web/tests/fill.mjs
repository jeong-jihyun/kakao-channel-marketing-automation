// 시험 데이터 채우기 → 사용 순서 1~7번을 차례로 눌러 끝까지 간다.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const see = (t, q = p) => q.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
const shot = async (n, q = p, full = false) => { if (process.env.SHOT) { await q.waitForTimeout(400); await q.screenshot({ path: `${process.env.SHOT}/f${n}.png`, fullPage: full }); } };
const guide = async () => { await p.goto(`${base}/guide`); await see('소식 메시지는 이렇게'); await p.waitForTimeout(400); };
await p.goto(`${base}/messages`); await p.getByRole('link', { name: '사용 순서' }).click(); await see('데이터를 채우고');
const t0 = Date.now(); await p.getByRole('button', { name: '시험 데이터 채우기' }).click(); await see('시험 데이터를 가득 채웠어요'); console.log(`채우기 ${Date.now() - t0}ms`);
await see('시험 손님 87명'); await see('시험 쿠폰 49장'); await shot(1, p, true);
await p.getByRole('link', { name: '동의 기록 보기' }).click(); await p.waitForURL(/consent/); await p.locator('.cards > li').first().waitFor(); assert.equal(await p.locator('.cards > li').count(), 17); await shot(2);
await guide(); await p.getByRole('link', { name: '메시지 보기', exact: true }).click(); await see('준비 11'); await shot(3);
await guide(); await p.getByRole('link', { name: '잘못된 예시 고쳐 보기' }).click(); await see('아침 8시부터'); await shot(4);
await guide(); await p.getByRole('link', { name: '예약된 메시지 보기' }).click(); await see('이 시각에 시험 발송해요'); await shot(5);
await guide(); const [g] = await Promise.all([c.waitForEvent('page'), p.getByRole('link', { name: '손님 화면 보기' }).click()]); await see('쿠폰 받기', g); await shot(6, g);
await guide(); await p.getByRole('link', { name: '쿠폰 써 보기' }).click(); await see('눌러서 써 볼 시험 번호'); await shot(7);
await p.locator('.trial button').first().click(); await p.getByLabel(/받은 돈/).fill('15000'); await p.getByRole('button', { name: '쿠폰 쓰기' }).click(); await see('쿠폰을 처리했어요');
await p.getByRole('link', { name: '성과 보기' }).click(); await see('시험 결과'); await shot(8, p, true);
await guide(); await see('시험 쿠폰 50장');
// 두 번 채워도 늘지 않고, 지우면 처음처럼 비워진다
await p.goto(`${base}/my`); await p.getByRole('button', { name: '시험 데이터 채우기' }).click(); await p.waitForURL(/guide/); await see('시험 손님 87명');
const n = await p.evaluate(() => JSON.parse(localStorage.getItem('dangoltalk.v1')).messages); assert.equal(new Set(n.map((m) => m.id)).size, n.length);
await p.goto(`${base}/my`); await p.getByRole('button', { name: '예시 지우고 시작하기' }).click(); await p.goto(`${base}/messages`); await see('메시지가 없어요');
await p.goto(`${base}/results`); await p.waitForTimeout(500); assert.equal(await p.getByText('시험 결과').count(), 0);
assert.deepEqual(errors, []); await b.close(); console.log('시험 데이터와 사용 순서 통과');
