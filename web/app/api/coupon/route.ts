// 사장님이 손님의 쿠폰 번호를 처리한다.
import { fail, failFrom, readToken, rpc, sameOrigin } from '@/lib/server';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  if (!/^\d{6}$/.test(b?.number ?? '') || !Number.isInteger(b.amount) || b.amount < 0 || b.amount > 100_000_000) return fail(400, '쿠폰 번호와 받은 돈을 확인해 주세요');
  const token = await readToken();
  if (!token) return fail(404, '아직 보낸 쿠폰이 없어요');
  try { return Response.json(await rpc('use', { p_token: token, p_number: b.number, p_amount: b.amount })); } catch (e) { return failFrom(e); }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  const number = new URL(req.url).searchParams.get('number') ?? '';
  if (!token || !/^\d{6}$/.test(number)) return fail(400, '되돌릴 쿠폰을 찾지 못했어요');
  try { return (await rpc<boolean>('unuse', { p_token: token, p_number: number })) ? Response.json({ ok: true }) : fail(409, '되돌릴 수 없는 쿠폰이에요'); } catch (e) { return failFrom(e); }
}
