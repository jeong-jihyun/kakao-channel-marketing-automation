// DB 스케줄러가 1분마다 보낼 것이 있을 때만 부른다. 비밀이 맞는지는 DB 함수가 확인한다.
import { sendToMe } from '@/lib/kakao';
import { broadcast, sendPeople, type Outgoing, type PeopleJob, type SendgoKeys } from '@/lib/sendgo';
import { fail, rpc, RpcError } from '@/lib/server';

export const maxDuration = 60;

export async function POST(req: Request) {
  const secret = req.headers.get('x-dispatch-secret') ?? '';
  if (secret.length !== 64) return fail(403, '허락되지 않은 요청이에요');
  let jobs: (Outgoing & { mode: 'me' | 'real'; coupon: string | null; link: string | null; image: string | null; keys: SendgoKeys | null; kakao: string | null })[];
  try { jobs = await rpc('claim', { p_secret: secret }); } catch (e) { return e instanceof RpcError && e.code === 'FORBIDDEN' ? fail(403, '허락되지 않은 요청이에요') : fail(502, 'DB가 답하지 못했어요'); }
  const done = (id: string, r: { status: string; providerId: string | null; error: string | null }) => rpc('finish', { p_secret: secret, p_id: id, p_status: r.status, p_provider_id: r.providerId, p_error: r.error }).catch((e) => console.error('finish', id, String(e)));
  await Promise.all(jobs.map(async (j) => {
    if (j.mode === 'me') {
      const r = j.kakao ? await sendToMe(j.kakao, { title: j.title, body: j.body, coupon: j.coupon, code: j.code!, link: j.link, image: j.image }) : { status: 'failed', providerId: null, error: 'KAKAO_LOGIN', refresh: null };
      if (r.refresh) await rpc('kakao_renew', { p_secret: secret, p_send: j.id, p_refresh: r.refresh }).catch((e) => console.error('renew', String(e)));
      return done(j.id, r);
    }
    const r = j.keys ? await broadcast(j.keys, j) : { status: 'failed', providerId: null, error: '발송 연결이 없어요' };
    return done(j.id, r);
  }));
  // 쿠폰 행사: 100명씩 집어 보낸다. 시간이 모자라면 다음 1분에 이어서 보낸다
  const until = Date.now() + 35_000; const seen = new Map<string, string>(); let people = 0;
  try {
    while (Date.now() < until) {
      const j = await rpc<PeopleJob | null>('ev_claim', { p_secret: secret });
      if (!j?.people?.length) break;
      const r = await sendPeople(j, seen);
      await rpc('ev_sent', { p_secret: secret, p_ids: j.people.map((p) => p.id), p_status: r.status, p_error: r.error });
      people += j.people.length;
    }
  } catch (e) { console.error('event', String(e).slice(0, 200)); }
  return Response.json({ count: jobs.length, people });
}
