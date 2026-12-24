// 쿠폰 행사 처음부터 끝까지: 주문 → 디자인 → 업주 승인 → 엑셀 명단 → 예약 → 손님 → 계산대 → 결과와 정산
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const sql = (q) => fetch('http://localhost:4011/sql', { method: 'POST', body: q }).then((r) => r.json());
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = []; const SIZE = { viewport: { width: Number(process.env.W ?? 390), height: 844 } };
const person = async () => { const c = await b.newContext(SIZE); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/40\d|429/.test(m.text())) errors.push(m.text()); }); return p; };
const see = (p, t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 7000 }).catch(async () => { throw new Error(`안 보임: ${t}\n${(await p.locator('main').innerText()).slice(0, 900)}`); });
const tap = (p, t) => p.getByRole('button', { name: t }).filter({ visible: true }).first().click();
const shot = async (p, n) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${n} 가로 넘침 ${o}`); if (process.env.SHOT) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.SHOT}/${n}.png`, fullPage: true }); } };
const p = await person();
await p.goto(base); await see(p, '첫 쿠폰을 만들어'); await shot(p, '00-empty');
await p.getByRole('link', { name: '쿠폰 주문하기' }).click();
await tap(p, '주문하고 디자인하기'); await see(p, '가게 이름을 20자까지');
await p.getByLabel('가게 이름').fill('행복분식'); await p.getByLabel('얼마 이상 살 때').fill('1000'); await tap(p, '주문하고 디자인하기'); await see(p, '할인보다 적은 금액');
await p.getByLabel('얼마 이상 살 때').fill('10,000'); await p.getByLabel('몇 장 만들까요?').fill('20'); await shot(p, '01-order'); await tap(p, '주문하고 디자인하기');
await see(p, '쿠폰 디자인을 정해요'); await p.waitForTimeout(500);
for (const t of ['숫자 크게', '음식 사진', '종이 쿠폰', '겨울 행사', '그릇 그림']) await tap(p, t);
await p.getByLabel('한 줄 문구').fill('따끈한 떡볶이 드시러 오세요'); await shot(p, '02-design'); await tap(p, '이 디자인으로 하기');
await see(p, '이대로 만들까요?'); await tap(p, /쿠폰 한 장당/); await see(p, '1,000원'); await p.waitForTimeout(400); await shot(p, '03-approve');
const id = p.url().match(/event\/([0-9a-f-]+)/)[1];
const owner = (await p.locator('.addr').innerText()).split('/o/')[1]; const o = await person();
await o.goto(`${base}/o/${owner}`); await see(o, '이 쿠폰으로 만들까요?'); await shot(o, '04-owner');
// 업주가 보는 사이에 요금 방식을 바꾸면, 새 내용을 다시 보게 한다
await tap(p, /행사 한 건당/); await see(p, '50,000원'); await p.waitForTimeout(500); await tap(o, '이대로 승인하기'); await see(o, '내용이 바뀌었어요'); await see(o, '50,000원');
await tap(o, '이대로 승인하기'); await see(o, '의 결과예요');
await p.goto(`${base}/event/${id}?step=people`); await see(p, '누구에게 보낼까요?');
await p.locator('#p-file').setInputFiles('tests/people.xlsx'); await see(p, '6줄을 읽었어요'); await tap(p, '명단 올리기'); await see(p, '확인하고 표시해');
await p.getByLabel(/광고를 받겠다고/).check(); await tap(p, '명단 올리기'); await see(p, '4명에게 보낼 수'); await see(p, '중복 1, 틀린 번호 1'); await shot(p, '05-people');
await tap(p, '보낼 때 정하기'); await tap(p, /켜짐/); await see(p, '연결하지 않았어요'); await shot(p, '06-real-off'); await tap(p, /꺼짐/);
await tap(p, '예약하기'); await see(p, '예약했어요'); await shot(p, '07-booked');
// 켜 둔 화면은 예약 시각이 다가오면 새로고침 없이 바뀐다
await p.clock.install(); await p.reload(); await see(p, '예약했어요'); await sql(`update dangoltalk.events set send_at = now(); select dangoltalk.tick();`);
await p.clock.fastForward('24:00:00'); await p.clock.runFor(11_000); await see(p, '다 보냈어요'); await p.clock.setSystemTime(new Date()); await p.clock.resume(); await p.reload(); await see(p, '다 보냈어요'); await see(p, '4 / 4명'); await shot(p, '08-sent');
// 명단 손님
const [t] = await sql(`select key, number from dangoltalk.tickets where listed limit 1`); const g = await person();
await g.goto(`${base}/e/${t.key}`); await see(g, '시험으로 보낸'); await shot(g, '09-guest'); await tap(g, '쿠폰 받기'); await see(g, '계산할 때 이 화면을'); assert.equal((await g.locator('.num8').innerText()).replace(' ', ''), t.number); await shot(g, '10-coupon');
// 포스터 손님
const [e] = await sql(`select code from dangoltalk.events`); const g2 = await person(); await g2.goto(`${base}/e/${e.code}?s=poster`); await tap(g2, '쿠폰 받기'); await see(g2, '계산할 때 이 화면을'); const n2 = (await g2.locator('.num8').innerText()).replace(' ', ''); assert.notEqual(n2, t.number); await g2.reload(); await see(g2, '계산할 때 이 화면을'); assert.equal((await g2.locator('.num8').innerText()).replace(' ', ''), n2, '다시 열어도 같은 번호');
// 계산대
await p.goto(`${base}/till`); await p.getByRole('link', { name: /행복분식/ }).click(); await see(p, '행복분식 계산대');
await p.getByLabel(/쿠폰 번호/).fill('0000 0000'); await tap(p, '확인하기'); await see(p, '받지 마세요'); await shot(p, '11-fake');
await p.getByLabel(/쿠폰 번호/).fill(t.number); await p.keyboard.press('Enter'); await see(p, '2,000원 할인, 쓸 수 있어요'); await p.getByLabel('손님이 산 금액').fill('9,000'); await tap(p, '쿠폰 쓰기'); await see(p, '10,000원 이상 살 때만');
await p.getByLabel('손님이 산 금액').fill('12,000'); await see(p, '10,000원을 받아요'); await shot(p, '12-ok'); await tap(p, '쿠폰 쓰기'); await see(p, '10,000원 받으세요'); await shot(p, '13-used');
await p.getByLabel(/쿠폰 번호/).fill(t.number); await tap(p, '확인하기'); await see(p, '이미 쓴 쿠폰이에요');
await g.reload(); await see(g, '사용한 쿠폰이에요'); await shot(g, '14-spent');
await tap(g, '쿠폰 그만 받기'); await tap(g, /^그만 받기$/); await see(g, '보내지 않을게요');
// 결과
await p.goto(`${base}/event/${id}?step=result`); await see(p, '얼마나 왔나요?'); await see(p, '매장 포스터'); await see(p, '50,000원'); await tap(p, '시험 손님 넣기'); await see(p, '시험 손님이 섞인'); await shot(p, '15-result'); await tap(p, '시험 손님 빼기'); await see(p, '손님이 온 것처럼'); await tap(p, '입금 확인했어요'); await see(p, '입금 확인 취소');
await p.goto(`${base}/event/${id}/poster`); await see(p, '카메라로 찍으면'); await p.waitForTimeout(400); await shot(p, '16-poster');
await o.reload(); await see(o, '확인했어요'); await shot(o, '17-owner-result');
await p.goto(base); await see(p, '2명이 받고 1장을'); await shot(p, '18-home');
// 그림이 정말 만들어졌는지
const art = await fetch(`${base}/api/art/${e.code}`); assert.equal(art.headers.get('content-type'), 'image/jpeg'); assert.ok((await art.arrayBuffer()).byteLength > 15000);
assert.deepEqual(errors, []); await b.close(); console.log('행사 끝까지 통과');
