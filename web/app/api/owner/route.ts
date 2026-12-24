// 업주가 받은 주소에서 승인한다.
import { fail, failFrom, rpc, sameOrigin } from '@/lib/server';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 화면에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  if (!/^[0-9a-f]{32}$/.test(b?.key ?? '') || !Number.isInteger(b.rev)) return fail(404, '행사를 찾지 못했어요');
  try { await rpc('ev_owner_approve', { p_key: b.key, p_rev: b.rev }); return Response.json({ ok: true }); } catch (e) { return failFrom(e); }
}
