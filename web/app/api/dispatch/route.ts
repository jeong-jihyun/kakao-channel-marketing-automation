// DB 스케줄러가 1분마다 보낼 것이 있을 때만 부른다. 비밀이 맞는지는 DB 함수가 확인한다.
import { sendToMe } from '@/lib/kakao';
import { broadcast, type Outgoing, type SendgoKeys } from '@/lib/sendgo';
import { fail, rpc, RpcError } from '@/lib/server';

export const maxDuration = 60;

export async function POST(req: Request) {
  const secret = req.headers.get('x-dispatch-secret') ?? '';
  if (secret.length !== 64) return fail(403, '허락되지 않은 요청이에요');
  let jobs: (Outgoing & { mode: 'me' | 'real'; coupon: string | null; keys: SendgoKeys | null; kakao: string | null })[];
  try { jobs = await rpc('claim', { p_secret: secret }); } catch (e) { return e instanceof RpcError && e.code === 'FORBIDDEN' ? fail(403, '허락되지 않은 요청이에요') : fail(502, 'DB가 답하지 못했어요'); }
  const done = (id: string, r: { status: string; providerId: string | null; error: string | null }) => rpc('finish', { p_secret: secret, p_id: id, p_status: r.status, p_provider_id: r.providerId, p_error: r.error }).catch((e) => console.error('finish', id, String(e)));
  await Promise.all(jobs.map(async (j) => {
    if (j.mode === 'me') {
      const r = j.kakao ? await sendToMe(j.kakao, { title: j.title, body: j.body, coupon: j.coupon, code: j.code! }) : { status: 'failed', providerId: null, error: 'KAKAO_LOGIN', refresh: null };
      if (r.refresh) await rpc('kakao_renew', { p_secret: secret, p_send: j.id, p_refresh: r.refresh }).catch((e) => console.error('renew', String(e)));
      return done(j.id, r);
    }
    const r = j.keys ? await broadcast(j.keys, j) : { status: 'failed', providerId: null, error: '발송 연결이 없어요' };
    return done(j.id, r);
  }));
  return Response.json({ count: jobs.length });
}
