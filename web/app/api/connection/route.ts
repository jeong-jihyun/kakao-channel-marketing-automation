import { SendgoError, getToken } from '@/lib/sendgo';
import { fail, failFrom, readToken, rpc, sameOrigin, withShop } from '@/lib/server';

export const maxDuration = 30;

/** 키는 서버를 거쳐 DB 금고(vault)에 잠가 둔다. 화면에는 끝 4자리만 돌려준다. */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  const keys = { accessKey: String(b?.accessKey ?? '').trim(), secretKey: String(b?.secretKey ?? '').trim(), senderKey: String(b?.senderKey ?? '').trim() };
  if (Object.values(keys).some((v) => v.length < 8 || v.length > 300)) return fail(400, '세 칸을 모두 채워 주세요');
  try { await getToken(keys); } catch (e) {
    return e instanceof SendgoError && e.status < 500 ? fail(400, '샌드고가 이 키를 받아 주지 않았어요. 키를 다시 확인해 주세요') : fail(502, '샌드고가 답하지 못했어요. 잠시 뒤에 다시 해 주세요');
  }
  try { await withShop((t) => rpc('connect', { p_token: t, p_keys: keys, p_hint: keys.senderKey.slice(-4) })); return Response.json({ ok: true }); } catch (e) { return failFrom(e); }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  if (!token) return Response.json({ ok: true });
  try { await rpc('connect', { p_token: token, p_keys: null, p_hint: null }); return Response.json({ ok: true }); } catch (e) { return failFrom(e); }
}
