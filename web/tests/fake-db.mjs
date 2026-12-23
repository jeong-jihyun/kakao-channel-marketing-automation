// 인터넷 없이 시험할 때 쓰는 가짜 DB. node tests/fake-db.mjs 뒤 SUPABASE_URL=http://localhost:4010 으로 앱을 켠다.
import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
const shops = new Map(); const sends = []; const coupons = [];
const no = (c) => { throw new Error(c); };
const shop = (t) => (shops.has(t) ? t : no('NO_SHOP'));
const fn = {
  open: () => { const t = randomBytes(32).toString('hex'); shops.set(t, 1); return t; },
  kakao: (a) => { shops.set(shop(a.p_token), a.p_refresh ? 2 : 1); return null; },
  status: (a) => ({ connected: null, kakao: shops.get(a.p_token) === 2, sends: sends.filter((s) => s.shop === shop(a.p_token)).map((s) => { const c = coupons.filter((x) => x.send === s.id); return { ...s, taken: c.length, used: c.filter((x) => x.usedAt).length, sales: c.reduce((n, x) => n + (x.amount ?? 0), 0) }; }) }),
  book: (a) => { shop(a.p_token); const now = new Date().toISOString(); const s = { id: randomUUID(), shop: a.p_token, message_id: a.p_message_id, mode: a.p_mode, kind: a.p_kind, title: a.p_title, body: a.p_body, shopName: a.p_shop_name, coupon: a.p_coupon, days: a.p_days, code: randomBytes(6).toString('hex'), send_at: a.p_send_at ?? now, status: a.p_send_at ? 'scheduled' : 'sent', finished_at: a.p_send_at ? null : now, error: null, created_at: now }; sends.unshift(s); return s.id; },
  cancel: (a) => { const s = sends.find((x) => x.id === a.p_id); s.status = 'cancelled'; return true; },
  page: (a) => { const s = sends.find((x) => x.code === a.p_code && x.status === 'sent'); return s ? { mode: s.mode, kind: s.kind, title: s.title, body: s.body, shop: s.shopName, coupon: s.coupon, until: new Date(Date.now() + s.days * 864e5 + 324e5).toISOString().slice(0, 10) } : null; },
  take: (a) => { const s = sends.find((x) => x.code === a.p_code) ?? no('NO_COUPON'); let c = coupons.find((x) => x.send === s.id && x.holder === a.p_holder); if (!c) coupons.push(c = { send: s.id, shop: s.shop, holder: a.p_holder, number: String(100000 + coupons.length * 37), usedAt: null, amount: null }); return { number: c.number, usedAt: c.usedAt }; },
  use: (a) => { const c = coupons.find((x) => x.shop === shop(a.p_token) && x.number === a.p_number) ?? no('NO_COUPON'); if (c.usedAt) no('USED'); c.usedAt = new Date().toISOString(); c.amount = a.p_amount; return {}; },
  unuse: (a) => { const c = coupons.find((x) => x.number === a.p_number); c.usedAt = null; c.amount = null; return true; },
};
http.createServer(async (q, r) => {
  let b = ''; for await (const x of q) b += x;
  try { const v = fn[q.url.split('dangoltalk_')[1]](JSON.parse(b || '{}')); r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(v)); }
  catch (e) { r.writeHead(400, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ message: e.message })); }
}).listen(4010);
