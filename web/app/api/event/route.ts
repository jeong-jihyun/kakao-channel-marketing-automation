// 쿠폰 행사: 주문, 디자인, 승인, 명단, 발송 예약, 정산
import { kstDate } from '@/lib/core';
import { orderProblem, type Order } from '@/lib/event';
import { fail, failFrom, readToken, rpc, sameOrigin, withShop } from '@/lib/server';

const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
export async function GET(req: Request) {
  const token = await readToken();
  const id = new URL(req.url).searchParams.get('id');
  if (!token) return id ? fail(404, '행사를 찾지 못했어요', 'NO_EVENT') : Response.json({ clients: [], events: [] });
  if (id && !ID.test(id)) return fail(404, '행사를 찾지 못했어요', 'NO_EVENT');
  try { return Response.json(id ? await rpc('ev_get', { p_token: token, p_id: id }) : await rpc('ev_list', { p_token: token })); }
  catch (e) { return !id && (e as { code?: string }).code === 'NO_SHOP' ? Response.json({ clients: [], events: [] }) : failFrom(e); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  if (!b || (b.id != null && !ID.test(b.id)) || (b.id == null && b.do !== 'order')) return fail(400, '다시 해 주세요');
  try {
    if (b.do === 'order') {
      const o = b.order as Order; const n = (v: unknown) => (typeof v === 'number' ? v : NaN); const s = (v: unknown) => (typeof v === 'string' ? v : '');
      const clean: Order = { shop: s(o?.shop).trim(), kind: o?.kind, val: o?.kind === 'gift' ? 0 : n(o?.val), gift: o?.kind === 'gift' ? s(o?.gift).trim() : '', cap: o?.kind === 'pct' ? n(o?.cap) : 0, min: n(o?.min), qty: n(o?.qty), from: s(o?.from), to: s(o?.to), need: o?.need === undefined ? 0 : n(o.need) };
      const bad = ['won', 'pct', 'gift'].includes(clean.kind) ? orderProblem(clean, kstDate(new Date())) : { text: '혜택을 골라 주세요' };
      if (bad) return fail(400, bad.text);
      return Response.json({ id: await withShop((t) => rpc<string>('ev_put', { p_token: t, p_id: b.id ?? null, p: clean })) });
    }
    const token = await readToken();
    if (!token) return fail(404, '행사를 찾지 못했어요', 'NO_EVENT');
    const own = { p_token: token, p_id: b.id };
    switch (b.do) {
      case 'art': {
        // 그림이 정말 JPEG인지 앞머리로 확인한다
        if (typeof b.art !== 'string' || b.art.length > 540_000 || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(b.art)) return fail(400, '그림을 저장하지 못했어요. 다른 그림으로 해 주세요');
        const d = b.design ?? {};
        await rpc('ev_art', { ...own, p_art: b.art, p_design: { mode: d.mode === 'up' ? 'up' : 'tpl', tpl: String(d.tpl ?? 'plain').slice(0, 10), color: Number(d.color) || 0 }, p_head: String(b.head ?? '').trim().slice(0, 26) }); break;
      }
      case 'fee': if (!['event', 'each'].includes(b.fee)) return fail(400, '요금 방식을 골라 주세요'); await rpc('ev_fee', { ...own, p_fee: b.fee }); break;
      case 'approve': await rpc('ev_approve', own); break;
      case 'people': {
        if (!Array.isArray(b.phones) || !b.phones.length || b.phones.length > 10_000 || !b.phones.every((p: unknown) => typeof p === 'string' && p.length <= 20)) return fail(400, '번호를 1개부터 10,000개까지 올려 주세요');
        if (b.agreed !== true) return fail(400, '광고를 받겠다고 한 손님인지 확인해 주세요');
        return Response.json(await rpc('ev_people', { ...own, p_phones: b.phones }));
      }
      case 'book': {
        const at = b.sendAt ?? null;
        if (!['test', 'real'].includes(b.mode) || (at !== null && (typeof at !== 'string' || Number.isNaN(Date.parse(at))))) return fail(400, '보낼 시각을 골라 주세요');
        await rpc('ev_book', { ...own, p_mode: b.mode, p_send_at: at }); break;
      }
      case 'unbook': await rpc('ev_unbook', own); break;
      case 'paid': await rpc('ev_paid', { ...own, p_on: b.on === true }); break;
      case 'demo': await rpc('ev_demo', { ...own, p_on: b.on === true }); break;
      case 'delete': await rpc('ev_delete', own); break;
      default: return fail(400, '다시 해 주세요');
    }
    return Response.json({ ok: true });
  } catch (e) { return failFrom(e); }
}
