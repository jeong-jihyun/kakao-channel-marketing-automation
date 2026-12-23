import { fail, failFrom, readToken, rpc, sameOrigin, withShop } from '@/lib/server';
import { kakaoReady } from '@/lib/kakao';
import { BODY_MAX, TITLE_MAX } from '@/lib/writing';

const EMPTY = { connected: null, login: false, kakao: false, sends: [] };

export async function GET() {
  const token = await readToken();
  const kakaoOn = { kakaoReady: kakaoReady() };
  if (!token) return Response.json({ ...EMPTY, ...kakaoOn });
  try { return Response.json({ ...(await rpc<object>('status', { p_token: token })), ...kakaoOn }); }
  catch (e) { return (e as { code?: string }).code === 'NO_SHOP' ? Response.json({ ...EMPTY, ...kakaoOn }) : failFrom(e); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const b = await req.json().catch(() => null);
  const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
  const at = b?.sendAt ?? null;
  if (!b || !text(b.messageId, 64) || !text(b.title, TITLE_MAX) || !text(b.body, BODY_MAX) || !['ad', 'info'].includes(b.kind) || !['test', 'me', 'real'].includes(b.mode) || (at !== null && (typeof at !== 'string' || Number.isNaN(Date.parse(at)))))
    return fail(400, '보낼 내용이 맞지 않아요');
  if ((b.coupon != null && !text(b.coupon, 40)) || (b.couponDays != null && ![7, 14, 30].includes(b.couponDays))) return fail(400, '쿠폰 내용이 맞지 않아요');
  try {
    const id = await withShop((t) => rpc<string>('book', { p_token: t, p_message_id: b.messageId, p_mode: b.mode, p_kind: b.kind, p_title: b.title.trim(), p_body: b.body.trim(), p_send_at: at, p_shop_name: String(b.shopName ?? '').slice(0, 40), p_coupon: b.coupon ?? null, p_days: b.couponDays ?? 14 }));
    return Response.json({ id });
  } catch (e) { return failFrom(e); }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!token || !/^[0-9a-f-]{36}$/.test(id)) return fail(400, '취소할 예약을 찾지 못했어요');
  try {
    return (await rpc<boolean>('cancel', { p_token: token, p_id: id })) ? Response.json({ ok: true }) : fail(409, '이미 보내기 시작해서 취소할 수 없어요');
  } catch (e) { return failFrom(e); }
}
