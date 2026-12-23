import { cache } from 'react';
import type { Metadata } from 'next';
import { rpc } from '@/lib/server';
import { Guest, type GuestPage } from '@/components/guest';

type Props = { params: Promise<{ code: string }> };
const load = cache(async (code: string) => (/^[0-9a-f]{12}$/.test(code) ? rpc<GuestPage | null>('page', { p_code: code }) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).code).catch(() => null);
  return { title: { absolute: p ? p.title : '메시지를 찾을 수 없어요' }, description: p?.coupon ? `${p.shop} 쿠폰: ${p.coupon}` : p?.shop, robots: { index: false } };
}
export default async function Page({ params }: Props) {
  const { code } = await params;
  const p = await load(code);
  return p ? <Guest code={code} page={p} /> : <div className="empty"><b>메시지를 찾을 수 없어요</b><p>주소가 잘렸거나 지워진 메시지예요. 받은 카카오톡에서 다시 눌러 주세요.</p></div>;
}
