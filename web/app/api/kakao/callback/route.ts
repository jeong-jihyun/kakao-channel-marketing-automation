import { cookies } from 'next/headers';
import { exchange, ownerOf } from '@/lib/kakao';
import { keepToken, readToken, rpc } from '@/lib/server';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const kept = (() => { try { return JSON.parse(jar.get('dt_kakao')?.value ?? '') as { state: string; back: string; talk: boolean }; } catch { return null; } })();
  jar.delete({ name: 'dt_kakao', path: '/api/kakao' });
  const go = (result: string) => { const to = new URL(kept?.back ?? '/my', url); to.searchParams.set('kakao', result); return Response.redirect(to, 303); };
  if (!kept || kept.state !== url.searchParams.get('state')) return go('fail');
  const code = url.searchParams.get('code');
  if (!code) return go('denied');
  try {
    const t = await exchange(code, new URL('/api/kakao/callback', url).href);
    const talk = t.scope.split(' ').includes('talk_message') && t.refresh !== null;
    await keepToken(await rpc<string>('login', { p_token: await readToken(), p_owner: await ownerOf(t.access), p_refresh: talk ? t.refresh : null }));
    if (kept.talk && !talk) return go('scope');
    if (!kept.talk) return go('login');
    return go('ok');
  } catch (e) { console.error('kakao', String((e as Error).message).slice(0, 200)); return go('fail'); }
}
