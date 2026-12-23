// DB 스케줄러가 1분마다 보낼 것이 있을 때만 부른다. 비밀이 맞는지는 DB 함수가 확인한다.
import { broadcast, type Outgoing, type SendgoKeys } from '@/lib/sendgo';
import { fail, rpc, RpcError } from '@/lib/server';

export const maxDuration = 60;

export async function POST(req: Request) {
  const secret = req.headers.get('x-dispatch-secret') ?? '';
  if (secret.length !== 64) return fail(403, '허락되지 않은 요청이에요');
  let jobs: (Outgoing & { keys: SendgoKeys | null })[];
  try { jobs = await rpc('claim', { p_secret: secret }); } catch (e) { return e instanceof RpcError && e.code === 'FORBIDDEN' ? fail(403, '허락되지 않은 요청이에요') : fail(502, 'DB가 답하지 못했어요'); }
  await Promise.all(jobs.map(async (j) => {
    const r = j.keys ? await broadcast(j.keys, j) : { status: 'failed', providerId: null, error: '발송 연결이 없어요' };
    await rpc('finish', { p_secret: secret, p_id: j.id, p_status: r.status, p_provider_id: r.providerId, p_error: r.error }).catch((e) => console.error('finish', j.id, String(e)));
  }));
  return Response.json({ count: jobs.length });
}
