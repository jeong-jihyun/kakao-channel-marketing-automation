import { cache } from 'react';
import type { Metadata } from 'next';
import { EventGuest, type CouponPage } from '@/components/event-guest';
import { kstDate } from '@/lib/core';
import { cond, SITE } from '@/lib/event';
import { rpc } from '@/lib/server';

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ s?: string }> };
const load = cache(async (k: string) => (/^([0-9a-f]{12}|[0-9a-f]{16})$/.test(k) ? rpc<CouponPage | null>('ev_page', { p_key: k }) : null));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).key).catch(() => null);
  if (!p) return { title: { absolute: '쿠폰을 찾을 수 없어요' }, robots: { index: false } };
  const title = `${p.shop} ${p.need ? `${p.need}번 오면 ` : ''}${p.benefit}`; const description = [p.head, cond(p), `${p.to.replaceAll('-', '.')}까지`].filter(Boolean).join(', ');
  return { title: { absolute: title }, description, robots: { index: false }, openGraph: { title, description, images: [{ url: `${SITE}/api/art/${p.code}`, width: 720, height: 720 }] } };
}
export default async function Page({ params, searchParams }: Props) {
  const { key } = await params; const p = await load(key); const { s } = await searchParams;
  return p ? <EventGuest k={key} src={typeof s === 'string' ? s : 'link'} p={p} today={kstDate(new Date())} /> : <div className="empty"><b>쿠폰을 찾을 수 없어요</b><p>주소가 잘렸거나 끝난 행사예요. 받은 메시지에서 다시 눌러 주세요.</p></div>;
}
