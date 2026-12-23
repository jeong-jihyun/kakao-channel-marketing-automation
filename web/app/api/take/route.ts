// 손님이 쿠폰을 받는다. 이름이나 전화번호는 받지 않는다.
import { fail, failFrom, rpc, sameOrigin } from '@/lib/server';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 화면에서만 받을 수 있어요');
  const b = await req.json().catch(() => null);
  if (!/^[0-9a-f]{12}$/.test(b?.code ?? '') || !/^[0-9a-f-]{36}$/.test(b?.holder ?? '')) return fail(400, '쿠폰을 찾지 못했어요');
  try { return Response.json(await rpc('take', { p_code: b.code, p_holder: b.holder })); } catch (e) { return failFrom(e); }
}
