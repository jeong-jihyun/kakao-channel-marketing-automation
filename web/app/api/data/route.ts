// 로그인한 가게의 기록을 읽고 저장한다. 로그인하지 않았으면 null.
import { fail, failFrom, readToken, rpc, sameOrigin } from '@/lib/server';

export async function GET() {
  const token = await readToken();
  if (!token) return Response.json(null);
  try { return Response.json(await rpc('load', { p_token: token })); }
  catch (e) { return (e as { code?: string }).code === 'NO_SHOP' ? Response.json(null) : failFrom(e); }
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  const b = await req.json().catch(() => null);
  if (!token || !Number.isInteger(b?.rev) || !b.data || !Array.isArray(b.data.messages) || !Array.isArray(b.data.consents) || !Array.isArray(b.data.templates) || typeof b.data.store !== 'object') return fail(400, '저장할 내용이 맞지 않아요');
  const { sample, touched, store, messages, consents, templates } = b.data;
  try { return Response.json({ rev: await rpc<number>('save', { p_token: token, p_rev: b.rev, p_data: { sample: !!sample, touched: !!touched, store, messages, consents, templates } }) }); } catch (e) { return failFrom(e); }
}
