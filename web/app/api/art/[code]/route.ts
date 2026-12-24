// 쿠폰 그림. 카카오톡 미리보기와 손님 화면이 쓴다. 승인 전 그림도 주소를 알면 보이므로 업주 승인 화면에서 쓴다.
import { rpc } from '@/lib/server';

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const art = /^[0-9a-f]{12}$/.test(code) ? await rpc<string | null>('ev_image', { p_code: code }).catch(() => null) : null;
  if (!art) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(art, 'base64')), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
