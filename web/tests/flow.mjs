// 실제로 눌러 보는 시험. 서버를 켠 뒤: node tests/flow.mjs [주소]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const see = (t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 4000 });
await p.goto(base); await see('확인할 일이 4개');
await see('11:30'); // 기기 시간대가 달라도 한국 시각
await p.getByRole('link', { name: '메시지 보기' }).click(); await see('오전 11시 30분부터');
await p.getByRole('button', { name: /^보냄/ }).first().click();
assert.equal(await p.locator('.rows > li').count(), 3);
await p.getByRole('button', { name: '메시지 쓰기' }).click(); await see('2단계에서 열려요');
await p.getByRole('link', { name: '성과' }).click(); await see('1,500,000원');
await p.getByRole('button', { name: '전체' }).click(); await see('2,604,000원'); await see('데이터 없음');
await p.getByRole('link', { name: '동의·대상' }).click(); await see('360명');
await p.getByRole('button', { name: /확인할 것/ }).click(); assert.equal(await p.locator('.cards > li').count(), 2);
await p.getByRole('link', { name: '마이', exact: true }).click();
await p.getByLabel('보내는 사람 연락처').fill('12'); await p.getByRole('button', { name: '저장하기' }).click(); await see('숫자 8~12자리');
await p.getByLabel('보내는 사람 연락처').fill('02-000-0000'); await p.getByLabel('보내는 사람 이름').fill('단골빵집'); await p.getByRole('button', { name: '저장하기' }).click(); await see('저장했어요');
await p.reload(); await see('가게 정보'); assert.equal(await p.getByLabel('보내는 사람 연락처').inputValue(), '02-000-0000');
await p.getByRole('button', { name: '예시 지우고 시작하기' }).click(); await see('내 데이터를 쓰고 있어요');
for (const [tab, text] of [['홈', '보낼 날을 정한 메시지가 없어요'], ['메시지', '메시지가 없어요'], ['동의·대상', '동의 기록이 없어요'], ['성과', '보낸 메시지가 없어요']]) {
  await p.getByRole('navigation').getByRole('link', { name: tab, exact: true }).click(); await see(text);
  if (process.env.SHOT) await p.screenshot({ path: `layout-check/empty-${tab}.png` });
}
await p.reload(); await see('보낸 메시지가 없어요');
await p.goto(base + '/my'); await p.getByRole('button', { name: '예시 다시 보기' }).click(); await see('예시 데이터를 보고 있어요');
assert.deepEqual(errors, []);
await b.close(); console.log('흐름 시험 통과');
