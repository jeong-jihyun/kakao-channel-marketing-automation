import { cookies } from 'next/headers';
import { exchange } from '@/lib/kakao';
import { rpc, withShop } from '@/lib/server';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const kept = (() => { try { return JSON.parse(jar.get('dt_kakao')?.value ?? '') as { state: string; back: string }; } catch { return null; } })();
  jar.delete({ name: 'dt_kakao', path: '/api/kakao' });
  const go = (result: string) => { const to = new URL(kept?.back ?? '/my', url); to.searchParams.set('kakao', result); return Response.redirect(to, 303); };
  if (!kept || kept.state !== url.searchParams.get('state')) return go('fail');
  const code = url.searchParams.get('code');
  if (!code) return go('denied');
  try {
    const t = await exchange(code, new URL('/api/kakao/callback', url).href);
    if (!t.scope.split(' ').includes('talk_message') || !t.refresh) return go('scope');
    await withShop((s) => rpc('kakao', { p_token: s, p_refresh: t.refresh }));
    return go('ok');
  } catch (e) { console.error('kakao', String((e as Error).message).slice(0, 200)); return go('fail'); }
}
