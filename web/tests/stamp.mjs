// 적립식 쿠폰 처음부터 끝까지: 주문 → 도장판 → 승인 → 손님 카드 → 도장 → 다 모음 → 무료 쿠폰 → 결과
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const sql = (q) => fetch('http://localhost:4011/sql', { method: 'POST', body: q }).then((r) => r.json());
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = []; const SIZE = { viewport: { width: Number(process.env.W ?? 390), height: 844 } };
const person = async () => { const c = await b.newContext(SIZE); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/40\d|429/.test(m.text())) errors.push(m.text()); }); return p; };
const see = (p, t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 9500 }).catch(async () => { throw new Error(`안 보임: ${t}\n${(await p.locator('main').innerText()).slice(0, 900)}`); });
const tap = (p, t) => p.getByRole('button', { name: t }).filter({ visible: true }).first().click();
const shot = async (p, n) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${n} 가로 넘침 ${o}`); if (process.env.SHOT) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.SHOT}/${n}.png`, fullPage: true }); } };
const yesterday = (n) => sql(`update dangoltalk.tickets set stamps = array(select s - interval '1 day' from unnest(stamps) s order by s) where number='${n}'`);
const p = await person();
await p.goto(`${base}/event/new`); await tap(p, /적립식/); await see(p, '다 모으면 드릴 혜택'); await p.getByLabel('가게 이름').fill('행복카페');
await p.getByLabel('몇 번 오면').fill('1'); await p.getByLabel('무엇을 드릴까요?').fill('커피 1잔'); await tap(p, '주문하고 디자인하기'); await see(p, '2번부터 20번까지 정할 수');
await p.getByLabel('몇 번 오면').fill('10'); await shot(p, 's01-order'); await tap(p, '주문하고 디자인하기');
await see(p, '도장판'); await tap(p, '깔끔한 기본'); assert.equal(await p.getByLabel('한 줄 문구').inputValue(), '10번 오면 드려요'); await tap(p, '도장판'); await shot(p, 's02-design');
// 횟수를 바꾸면 그림도 새로 만든다
await tap(p, '1. 주문'); await p.getByLabel('몇 번 오면').fill('3'); await tap(p, '고치고 디자인으로'); await see(p, '쿠폰 디자인을 정해요'); await tap(p, '이 디자인으로 하기');
await see(p, '이대로 만들까요?'); await see(p, '3번 오면 커피 1잔 무료'); await shot(p, 's03-approve'); await tap(p, '여기서 바로 승인하기'); await see(p, '누구에게 보낼까요?');
const [e] = await sql(`select id, code from dangoltalk.events`);
const g = await person(); await g.goto(`${base}/e/${e.code}?s=poster`); await shot(g, 's04-guest'); await tap(g, '적립 쿠폰 받기'); await see(g, '첫 도장을 찍어'); const n = (await g.locator('.num8').innerText()).replace(' ', '');
await p.goto(`${base}/till`); await p.getByRole('link', { name: /행복카페/ }).click();
const scan = async () => { await p.getByLabel(/쿠폰 번호/).fill(n); await p.keyboard.press('Enter'); };
await scan(); await see(p, '도장 0 / 3'); await shot(p, 's05-till'); await tap(p, '도장 찍기'); await see(p, '도장 1개째예요'); await see(p, '2번 더 오면'); await shot(p, 's06-stamped');
await see(g, '2번 더 오면 커피'); assert.equal(await g.locator('.stamps .on').count(), 1); await shot(g, 's07-card'); // 손님 화면도 저절로 바뀐다
await scan(); await see(p, '다시 찍을 수 없어요'); assert.equal(await p.getByRole('button', { name: '도장 찍기' }).count(), 0);
await yesterday(n); await scan(); await tap(p, '도장 찍기'); await see(p, '도장 2개째'); await tap(p, '잘못 찍었어요'); await scan(); await see(p, '도장 1 / 3'); await tap(p, '도장 찍기'); await see(p, '도장 2개째');
await yesterday(n); await scan(); await tap(p, '도장 찍기'); await see(p, '도장을 다 모았어요'); await shot(p, 's08-full-till');
await see(g, '다 모았어요! 커피 1잔 무료'); await shot(g, 's09-full');
// 다른 휴대폰에서 카드 주소로 열어도 같은 카드
const [t] = await sql(`select key from dangoltalk.tickets where number='${n}'`); const g2 = await person(); await g2.goto(`${base}/e/${t.key}`); await see(g2, '다 모았어요'); assert.equal((await g2.locator('.num8').innerText()).replace(' ', ''), n);
await tap(p, '지금 쓰기'); await see(p, '커피 1잔 무료, 쓸 수 있어요'); await shot(p, 's10-use'); await tap(p, '쿠폰 쓰기'); await see(p, '커피 1잔 드리세요'); await see(p, '따로 받을 돈은 없어요'); await shot(p, 's11-used');
await g.reload(); await see(g, '사용한 쿠폰이에요'); await scan(); await see(p, '이미 쓴 쿠폰이에요');
await p.goto(`${base}/event/${e.id}?step=result`); await see(p, '도장 찍음'); await see(p, '도장은 모두 3개'); await tap(p, '시험 손님 넣기'); await see(p, '시험 손님이 섞인'); await shot(p, 's12-result');
await p.goto(`${base}/event/${e.id}/poster`); await see(p, '적립 쿠폰을 받아요'); await shot(p, 's13-poster'); await p.goto(base); await see(p, '명이 모으고'); await shot(p, 's14-home');
assert.deepEqual(errors, []); await b.close(); console.log('적립 끝까지 통과');
