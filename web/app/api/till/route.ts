// 계산대: 쿠폰이 진짜인지 보고, 쓰고, 도장을 찍고, 잘못 눌렀으면 되돌린다. 계산대 주소를 아는 사람만 쓴다.
import { fail, failFrom, rpc, sameOrigin } from '@/lib/server';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 화면에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  if (!/^[0-9a-f]{24}$/.test(b?.till ?? '')) return fail(404, '계산대 주소가 맞지 않아요');
  try {
    if (b.do === 'recent') return Response.json(await rpc('ev_till', { p_till: b.till }));
    if (!/^\d{8}$/.test(b.number ?? '')) return fail(400, '쿠폰 번호 8자리를 넣어 주세요');
    const at = { p_till: b.till, p_number: b.number };
    if (b.do === 'check') return Response.json(await rpc('ev_check', at));
    if (b.do === 'use') return Number.isInteger(b.pay) ? Response.json(await rpc('ev_use', { ...at, p_pay: b.pay })) : fail(400, '결제 금액을 숫자로 적어 주세요');
    if (b.do === 'stamp') return Response.json(await rpc('ev_stamp', at));
    if (b.do === 'unstamp') return (await rpc<boolean>('ev_unstamp', at)) ? Response.json({ ok: true }) : fail(409, '하루가 지나 되돌릴 수 없어요');
    if (b.do === 'undo') return (await rpc<boolean>('ev_unuse', at)) ? Response.json({ ok: true }) : fail(409, '하루가 지나 되돌릴 수 없어요');
    return fail(400, '다시 해 주세요');
  } catch (e) { return failFrom(e); }
}
