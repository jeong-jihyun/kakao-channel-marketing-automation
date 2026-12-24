import { Till } from '@/components/till';
import { rpc } from '@/lib/server';
export const metadata = { title: '계산대', robots: { index: false }, referrer: 'same-origin' as const };
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const t = /^[0-9a-f]{24}$/.test(key) ? await rpc<{ shop: string; recent: [] } | null>('ev_till', { p_till: key }) : null;
  return t ? <Till till={key} shop={t.shop} first={t.recent} /> : <div className="empty"><b>계산대를 찾을 수 없어요</b><p>주소를 다시 확인하거나, 주소를 보내 준 사람에게 물어봐 주세요.</p></div>;
}
