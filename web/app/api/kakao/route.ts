// 카카오 로그인을 시작하거나(GET) 연결을 끊는다(DELETE).
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { kakaoReady, loginUrl } from '@/lib/kakao';
import { fail, failFrom, readToken, rpc, sameOrigin } from '@/lib/server';

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!kakaoReady()) return Response.redirect(new URL('/my?kakao=off', url), 303);
  const back = url.searchParams.get('back') ?? '';
  const talk = url.searchParams.get('talk') === '1';
  const state = randomBytes(16).toString('hex');
  // 돌아갈 곳은 이 앱의 화면만 허락한다
  (await cookies()).set('dt_kakao', JSON.stringify({ state, talk, back: /^\/(my|messages\/send\?id=[\w-]+)$/.test(back) ? back : '/my' }), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/kakao', maxAge: 600 });
  return Response.redirect(loginUrl(new URL('/api/kakao/callback', url).href, state, talk), 303);
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const token = await readToken();
  if (!token) return Response.json({ ok: true });
  try { await rpc('kakao', { p_token: token, p_refresh: null }); return Response.json({ ok: true }); } catch (e) { return failFrom(e); }
}
