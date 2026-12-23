import { dropToken, fail, failFrom, readToken, rpc, sameOrigin } from '@/lib/server';

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  try { if (token) await rpc('logout', { p_token: token }); await dropToken(); return Response.json({ ok: true }); } catch (e) { return failFrom(e); }
}
