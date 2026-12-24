// 손님이 쿠폰을 열고, 받고, 그만 받는다. 이름과 번호는 묻지 않는다.
import { fail, failFrom, rpc, sameOrigin } from '@/lib/server';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 화면에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  if (!/^([0-9a-f]{12}|[0-9a-f]{16})$/.test(b?.key ?? '')) return fail(404, '쿠폰을 찾지 못했어요');
  const src = ['talk', 'text', 'poster'].includes(b.src) ? b.src : 'link';
  try {
    if (b.do === 'open') { await rpc('ev_open', { p_key: b.key, p_src: src }); return Response.json({ ok: true }); }
    if (b.do === 'stop' && b.key.length === 16) { await rpc('ev_stop', { p_key: b.key }); return Response.json({ ok: true }); }
    if (b.do === 'take' && /^[0-9a-f-]{36}$/.test(b.holder ?? '')) return Response.json(await rpc('ev_take', { p_key: b.key, p_holder: b.holder, p_src: src }));
    return fail(400, '다시 해 주세요');
  } catch (e) { return failFrom(e); }
}
