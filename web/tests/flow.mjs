// 실제로 눌러 보는 시험. 서버를 켠 뒤: node tests/flow.mjs [주소]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// 발송 서버 흉내: 예약, 취소, 연결을 기억한다
const db = { connected: null, sends: [] };
await p.route('**/api/sends**', async (r) => {
  const q = r.request();
  if (q.method() === 'POST') { const b = q.postDataJSON(); if (b.mode === 'real' && !db.connected) return r.fulfill({ status: 409, json: { error: { message: '발송 연결이 아직 없어요' } } }); db.sends.unshift({ id: String(db.sends.length + 1), message_id: b.messageId, mode: b.mode, title: b.title, send_at: b.sendAt ?? new Date().toISOString(), status: 'scheduled', error: null, finished_at: null, created_at: '', code: 'abcdefabcdef', coupon: b.coupon, taken: 0, used: 0, sales: 0 }); return r.fulfill({ json: { id: '1' } }); }
  if (q.method() === 'DELETE') { const id = new URL(q.url()).searchParams.get('id'); db.sends.find((x) => x.id === id).status = 'cancelled'; return r.fulfill({ json: { ok: true } }); }
  return r.fulfill({ json: db });
});
await p.route('**/api/connection', (r) => { db.connected = r.request().method() === 'PUT' ? 'abcd' : null; return r.fulfill({ json: { ok: true } }); });
const finish = (status, error = null) => { Object.assign(db.sends[0], { status, error, finished_at: new Date().toISOString() }); };
const see = (t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 4000 });
await p.goto(base); await see('확인할 일 3');
await see('11:30'); // 기기 시간대가 달라도 한국 시각
await p.getByRole('link', { name: '보내러 가기' }).click(); await see('오전 11시 30분부터'); await see('발송 업체를 한 번 연결'); await see('쿠폰: 소금빵 두 개');
await p.getByRole('button', { name: '지금 시험하기' }).click(); await see('1분 안에 보내요'); finish('sent'); await p.getByText('손님이 되어 쿠폰을').waitFor({ timeout: 9000 });
await p.getByRole('link', { name: '메시지 목록' }).click();
await p.getByRole('button', { name: /^보냄/ }).first().click();
assert.equal(await p.locator('.rows > li').count(), 3);
await p.getByRole('link', { name: '메시지 쓰기' }).click(); await see('문구 도움');
await p.getByRole('button', { name: '저장만 하기' }).click(); await see('제목을 적어 주세요');
await p.getByRole('button', { name: '문구 도움 받기' }).click(); await p.getByRole('button', { name: /쉬는 날 안내/ }).click(); await see('채울 곳이 남았어요'); await see('안내 메시지');
assert.match(await p.getByLabel('내용', { exact: true }).inputValue(), /단골빵집 문을/);
await p.getByLabel('제목').fill('화요일은 쉬어요'); await p.getByLabel('내용', { exact: true }).fill('수요일에 오시면 쿠폰을 드려요.'); await see('광고로 봐야 할 수 있어요');
await p.reload(); await see('쓰던 글을 불러왔어요'); assert.equal(await p.getByLabel('제목').inputValue(), '화요일은 쉬어요');
await p.getByRole('button', { name: '광고로 바꾸기' }).click();
await p.getByRole('button', { name: '채널 친구 전체' }).click();
await p.getByLabel('보낼 날짜').fill('2020-01-01'); await p.getByLabel('보낼 시각').fill('10:00');
await p.getByRole('button', { name: '저장만 하기' }).click(); await see('지금보다 뒤의 날짜');
await p.getByLabel('보낼 날짜').fill('2099-01-01');
await p.getByRole('button', { name: '내 문구에 담기' }).click(); await p.getByRole('button', { name: '문구 도움 받기' }).click(); await p.getByRole('button', { name: '내 문구 1' }).click();
await p.getByRole('button', { name: 'AI 초안' }).click(); await p.getByLabel('무엇을 알리고 싶나요?').fill('소금빵 2+1');
await p.route('**/api/draft', (r) => r.fulfill({ json: { drafts: [{ title: '초안 제목', body: '초안 내용' }] } }));
await p.getByRole('button', { name: '초안 3개 받기' }).click(); await p.getByRole('button', { name: /초안 제목/ }).click();
assert.equal(await p.getByLabel('제목').inputValue(), '초안 제목');
await p.getByRole('button', { name: '되돌리기' }).click(); assert.equal(await p.getByLabel('제목').inputValue(), '화요일은 쉬어요');
await p.getByRole('button', { name: '저장하고 점검하기' }).click(); await see('보내기 전 점검'); await see('1가지가 남았어요');
await p.getByRole('button', { name: '직접 고르기' }).click(); await p.getByLabel('보낼 시각').fill('21:30'); await p.getByRole('button', { name: '이 시각으로 정하기' }).click(); await see('저녁 8시 50분까지만'); await see('2가지가 남았어요');
await p.getByRole('button', { name: /20:50/ }).click(); await see('1가지가 남았어요');
await p.getByLabel(/받겠다고 한 손님/).check();
await p.getByLabel('보낼 사람 수').fill('1,240'); await p.getByLabel('한 건 값').fill('15'); await p.getByLabel('한 달 예산').fill('1,000'); await p.getByLabel('값을 확인한 곳').click(); await see('18,600원'); await see('17,600원 많아요');
await p.reload(); await see('18,600원');
await p.getByRole('button', { name: '점검 마치기' }).click(); await see('점검을 마쳤어요'); await see('손님이 받을 메시지');
await p.getByRole('link', { name: '발송 연결하기' }).click(); await p.getByRole('button', { name: '키 넣기' }).click();
for (const k of ['액세스 키', '시크릿 키', '카카오 채널 프로필 키']) await p.getByLabel(k).fill('12345678');
await p.getByRole('button', { name: '연결하기', exact: true }).click(); await see('연결됐어요');
await p.goBack(); await p.getByRole('button', { name: '자동 발송 예약' }).click(); await see('1,240명, 예상 비용 18,600원'); await p.getByRole('button', { name: '네, 예약해요' }).click(); await see('저절로 나가요. 앱을 꺼도'.slice(0, 5));
await p.getByRole('button', { name: '예약 취소' }).waitFor();
const url = p.url(); await p.goto(url.replace('/send?', '/write?')); await see('예약된 메시지예요'); await p.goto(url.replace('/send?', '/check?')); await see('예약된 메시지예요');
await p.goto(url); await p.getByRole('button', { name: '예약 취소' }).click(); await see('예약 취소함');
await p.getByRole('button', { name: '지금 보내기' }).click(); await p.getByRole('button', { name: '네, 지금 보내요' }).click(); await see('1분 안에'); finish('failed', '잔액 부족'); await p.getByText('잔액 부족').waitFor({ timeout: 9000 });
await p.getByRole('link', { name: '메시지 목록' }).click(); await see('쓰고 점검해서'); await see('발송 실패');
await p.reload(); await see('수요일에 오시면');
await p.getByRole('link', { name: '고치기' }).filter({ visible: true }).click(); await p.getByLabel('제목').fill('수요일에 만나요'); await p.getByRole('button', { name: '저장만 하기' }).click(); await see('수요일에 만나요');
await p.getByRole('button', { name: '지우기' }).filter({ visible: true }).click(); await see('메시지를 지웠어요'); assert.equal(await p.locator('.rows > li').count(), 6);
await p.getByRole('button', { name: '되돌리기' }).click(); assert.equal(await p.locator('.rows > li').count(), 7);
await p.getByRole('link', { name: '성과', exact: true }).click(); await see('1,500,000원');
await p.getByRole('button', { name: '결과 고치기 비 오는 날 커피 할인' }).click(); await p.getByLabel('쓴 쿠폰 수').fill('9999'); await p.getByRole('button', { name: '저장하기' }).click(); await see('보낸 수보다 많아요');
await p.getByLabel('쓴 쿠폰 수').fill('40'); await p.getByRole('button', { name: '저장하기' }).click(); await see('쿠폰 40장');
await p.getByRole('button', { name: '전체' }).click(); await see('2,604,000원'); await see('데이터 없음');
await p.getByRole('link', { name: '동의·대상' }).click(); await see('360명');
await p.getByRole('button', { name: /확인할 것/ }).click(); assert.equal(await p.locator('.cards > li').count(), 2);
await p.getByRole('button', { name: '동의 기록 추가' }).click(); await p.getByRole('button', { name: '저장하기' }).click(); await see('무엇으로 받은 동의인지');
await p.getByLabel('무엇으로 받은 동의인가요?').fill('행사 동의'); await p.getByLabel('사람 수').fill('10'); await p.getByRole('button', { name: '저장하기' }).click(); await see('370명');
await p.getByRole('button', { name: '오늘 다시 확인했어요' }).click(); assert.equal(await p.locator('.cards > li').count(), 1);
await p.getByRole('button', { name: /전체/ }).click(); await p.getByRole('button', { name: '지우기 행사 동의' }).click(); await see('360명');
await p.getByRole('link', { name: '마이', exact: true }).click();
await p.getByLabel('보내는 사람 연락처').fill('12'); await p.getByRole('button', { name: '저장하기' }).click(); await see('숫자 8~12자리');
await p.getByLabel('보내는 사람 연락처').fill('02-000-0000'); await p.getByLabel('보내는 사람 이름').fill('단골빵집'); await p.getByRole('button', { name: '저장하기' }).click(); await see('저장했어요');
await p.reload(); await see('가게 정보'); assert.equal(await p.getByLabel('보내는 사람 연락처').inputValue(), '02-000-0000');
await p.getByRole('button', { name: '예시 지우고 시작하기' }).click(); await see('내 데이터를 쓰고 있어요');
for (const [tab, text] of [['홈', '수요일에 만나요'], ['메시지', '화요일은 쉬어요'], ['동의·대상', '계산대 QR로'], ['성과', '비 오는 날 커피']]) {
  await p.getByRole('navigation').getByRole('link', { name: tab, exact: true }).click(); await see(text);
  if (process.env.SHOT) await p.screenshot({ path: `layout-check/empty-${tab}.png` });
}
await p.reload(); await see('비 오는 날 커피');
await p.goto(base + '/my'); await p.getByRole('button', { name: '예시 다시 보기' }).click(); await see('예시 데이터를 보고 있어요');
assert.deepEqual(errors, []);
await b.close(); console.log('흐름 시험 통과');
