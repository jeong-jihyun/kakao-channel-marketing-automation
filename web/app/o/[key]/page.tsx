import { Owner } from '@/components/owner';
import type { EventData } from '@/lib/event';
import { rpc } from '@/lib/server';
export const metadata = { title: '쿠폰 확인', robots: { index: false }, referrer: 'same-origin' as const };
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const e = /^[0-9a-f]{32}$/.test(key) ? await rpc<EventData | null>('ev_owner', { p_key: key }) : null;
  return e ? <Owner k={key} e={e} /> : <div className="empty"><b>행사를 찾을 수 없어요</b><p>주소가 잘렸거나 지워진 행사예요.</p></div>;
}
