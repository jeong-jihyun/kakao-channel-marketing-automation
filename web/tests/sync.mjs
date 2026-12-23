// 기기 두 대로 이어 쓰기. fake-db 를 켜고, 앱은 SUPABASE_URL 과 KAKAO_CLIENT_ID=x KAKAO_CLIENT_SECRET=y 로 켠다.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:3000';
const db = async (f, b) => (await fetch(`http://localhost:4010/dangoltalk_${f}`, { method: 'POST', body: JSON.stringify(b) })).json();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];
const device = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return { c, p }; };
const see = (p, t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 6000 });
const owner = (process.pid.toString(16).padStart(4, '0')).repeat(16).slice(0, 64);
const login = async (x, o = owner) => { const old = (await x.c.cookies(base)).find((k) => k.name === 'dt_shop')?.value ?? null; await x.c.addCookies([{ name: 'dt_shop', value: await db('login', { p_token: old, p_owner: o, p_refresh: null }), url: base, httpOnly: true, sameSite: 'Lax' }]); };
const write = async (p, title) => { await p.goto(`${base}/messages/write`); await p.getByLabel('제목').fill(title); await p.getByLabel('내용', { exact: true }).fill('내용'); await p.getByRole('button', { name: '저장만 하기' }).click(); await see(p, '메시지를 저장했어요'); };
const saved = async (p) => { await p.waitForFunction(() => JSON.parse(localStorage.getItem('dangoltalk.sync') ?? '{"dirty":true}').dirty === false, null, { timeout: 8000 }); await p.waitForTimeout(300); };

const A = await device(); const B = await device();
await A.p.goto(`${base}/my`); await see(A.p, '이 기기에만 저장돼요');
if (process.env.SHOT) await A.p.screenshot({ path: `${process.env.SHOT}/l1.png`, fullPage: true });
await write(A.p, '로그인 전에 쓴 글'); // 로그인 전에 쓴 글도 따라간다
await login(A); await A.p.goto(`${base}/my`); await see(A.p, '카카오로 로그인했어요'); await saved(A.p);
if (process.env.SHOT) await A.p.screenshot({ path: `${process.env.SHOT}/l2.png`, fullPage: true });
await login(B); await B.p.goto(`${base}/messages`); await see(B.p, '로그인 전에 쓴 글');
await write(B.p, 'B가 쓴 글'); await saved(B.p);
await A.p.goto(`${base}/messages`); await see(A.p, 'B가 쓴 글');
// 인터넷이 끊긴 사이 양쪽에서 쓰면 둘 다 남는다
await A.p.goto(`${base}/messages/write`); await A.p.route('**/api/data', (r) => r.abort());
await A.p.getByLabel('제목').fill('끊긴 동안 쓴 글'); await A.p.getByLabel('내용', { exact: true }).fill('내용'); await A.p.getByRole('button', { name: '저장만 하기' }).click(); await see(A.p, '메시지를 저장했어요');
await write(B.p, '그 사이 B의 글'); await saved(B.p); await A.p.waitForTimeout(1200);
await A.p.goto(`${base}/my`); await A.p.getByRole('button', { name: '로그아웃' }).click(); await see(A.p, '아직 저장하지 못한 기록');
await A.p.unroute('**/api/data'); await A.p.goto(`${base}/messages`); await see(A.p, '그 사이 B의 글'); await see(A.p, '끊긴 동안 쓴 글'); await saved(A.p);
// 지운 것은 다른 기기에서도 사라진다
await A.p.getByRole('button', { name: /B가 쓴 글/ }).first().click(); await A.p.getByRole('button', { name: '지우기' }).filter({ visible: true }).click(); await A.p.waitForTimeout(900); await saved(A.p);
await B.p.goto(`${base}/messages`); await see(B.p, '끊긴 동안 쓴 글'); assert.equal(await B.p.getByText('B가 쓴 글', { exact: true }).count(), 0);
// 로그아웃하면 이 기기에서 지워지고, 다른 사람이 로그인해도 섞이지 않는다
await A.p.goto(`${base}/my`); await A.p.getByRole('button', { name: '로그아웃' }).click(); await see(A.p, '이 기기의 기록을 지웠어요');
await A.p.goto(`${base}/messages`); await see(A.p, '소금빵 2+1'); assert.equal(await A.p.getByText('끊긴 동안 쓴 글').count(), 0);
await login(B, 'f'.repeat(64)); await B.p.goto(`${base}/messages`); await B.p.waitForTimeout(1200); assert.equal(await B.p.getByText('끊긴 동안 쓴 글').count(), 0, '다른 계정에 섞임');
assert.deepEqual(errors, []); await b.close(); console.log('기기 두 대 시험 통과');
